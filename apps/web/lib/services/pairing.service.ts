import mongoose from "mongoose";
import {
  generatePairingCode,
  generateSecureToken,
  normalizePairingCode,
  sha256,
} from "@/lib/crypto";
import { HttpError } from "@/lib/api-response";
import { AuditEventModel } from "@/models/AuditEvent";
import { DeviceModel } from "@/models/Device";
import { NotificationModel } from "@/models/Notification";
import { PairingCodeModel } from "@/models/PairingCode";

const PAIRING_TTL_MS = 15 * 60 * 1000; // 15 minutes

export function formatPairingCodeDisplay(code: string): string {
  const clean = normalizePairingCode(code);
  if (clean.length === 8) {
    return `${clean.slice(0, 4)}-${clean.slice(4)}`;
  }
  return clean;
}

export async function createPairingCodeForOwner(
  ownerId: mongoose.Types.ObjectId,
  options?: { deviceName?: string; targetDeviceId?: string }
) {
  let targetDeviceObjectId: mongoose.Types.ObjectId | null = null;
  let deviceName = options?.deviceName ?? null;

  if (options?.targetDeviceId) {
    const targetDevice = await DeviceModel.findOne({
      _id: options.targetDeviceId,
      ownerId,
    });
    if (!targetDevice) {
      throw new HttpError(404, "DEVICE_NOT_FOUND", "Device not found.");
    }
    if (targetDevice.status !== "revoked") {
      throw new HttpError(
        400,
        "DEVICE_NOT_REVOKED",
        "Only a revoked device can be re-registered."
      );
    }
    targetDeviceObjectId = targetDevice._id;
    deviceName = deviceName || targetDevice.deviceName;
  }

  const rawCode = generatePairingCode(8);
  const codeHash = sha256(rawCode);
  const expiresAt = new Date(Date.now() + PAIRING_TTL_MS);

  await PairingCodeModel.create({
    ownerId,
    targetDeviceId: targetDeviceObjectId,
    deviceName,
    codeHash,
    expiresAt,
  });

  await AuditEventModel.create({
    ownerId,
    deviceId: targetDeviceObjectId,
    action: "pairing_created",
    summary: targetDeviceObjectId
      ? `Created re-registration pairing code for device "${deviceName ?? "Device"}".`
      : `Created pairing code for ${deviceName ? `"${deviceName}"` : "a new Windows device"}.`,
  });

  return {
    code: rawCode,
    formattedCode: formatPairingCodeDisplay(rawCode),
    expiresAt: expiresAt.toISOString(),
  };
}

export async function completeDevicePairing(input: {
  code: string;
  deviceName?: string;
  operatingSystem: string;
  agentVersion: string;
}) {
  const normalized = normalizePairingCode(input.code);
  const codeHash = sha256(normalized);
  const now = new Date();

  const pairing = await PairingCodeModel.findOneAndUpdate(
    {
      codeHash,
      usedAt: null,
      expiresAt: { $gt: now },
    },
    { $set: { usedAt: now } },
    { new: true }
  );

  if (!pairing) {
    throw new HttpError(
      400,
      "INVALID_PAIRING_CODE",
      "Pairing code is invalid, already used, or expired."
    );
  }

  const rawToken = generateSecureToken(32);
  const tokenHash = sha256(rawToken);
  const resolvedName =
    input.deviceName?.trim() || pairing.deviceName || "Child Windows PC";

  let device;
  if (pairing.targetDeviceId) {
    device = await DeviceModel.findOneAndUpdate(
      { _id: pairing.targetDeviceId, ownerId: pairing.ownerId },
      {
        $set: {
          deviceName: resolvedName,
          deviceTokenHash: tokenHash,
          operatingSystem: input.operatingSystem,
          agentVersion: input.agentVersion,
          lastSeen: now,
          status: "online",
          monitoringPaused: false,
          revokedAt: null,
        },
      },
      { new: true }
    );

    if (!device) {
      throw new HttpError(
        404,
        "DEVICE_NOT_FOUND",
        "Target device for re-registration no longer exists."
      );
    }

    await AuditEventModel.create({
      ownerId: pairing.ownerId,
      deviceId: device._id,
      action: "device_reregistered",
      summary: `Device "${device.deviceName}" was re-registered with a new credential.`,
    });
  } else {
    device = await DeviceModel.create({
      ownerId: pairing.ownerId,
      deviceName: resolvedName,
      deviceTokenHash: tokenHash,
      operatingSystem: input.operatingSystem,
      agentVersion: input.agentVersion,
      lastSeen: now,
      status: "online",
      monitoringPaused: false,
      revokedAt: null,
    });

    await AuditEventModel.create({
      ownerId: pairing.ownerId,
      deviceId: device._id,
      action: "device_paired",
      summary: `Device "${device.deviceName}" (${device.operatingSystem}) paired successfully.`,
    });
  }

  await NotificationModel.findOneAndUpdate(
    {
      ownerId: pairing.ownerId,
      deviceId: device._id,
      type: "device_paired",
      dateKey: `${device._id.toString()}:${now.toISOString().slice(0, 16)}`,
    },
    {
      $setOnInsert: {
        title: "Device Paired",
        message: `"${device.deviceName}" is now connected and monitoring transparently.`,
        read: false,
      },
    },
    { upsert: true }
  );

  return {
    deviceId: device._id.toString(),
    deviceToken: rawToken,
    deviceName: device.deviceName,
    syncIntervalSeconds: 60,
  };
}
