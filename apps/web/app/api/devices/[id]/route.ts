import mongoose from "mongoose";
import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { generateSecureToken, sha256 } from "@/lib/crypto";
import { handleApiError, HttpError, ok } from "@/lib/api-response";
import { createPairingCodeForOwner } from "@/lib/services/pairing.service";
import {
  computeLiveDeviceStatus,
  getDailyReport,
} from "@/lib/services/reports.service";
import { AuditEventModel } from "@/models/AuditEvent";
import { DeviceModel } from "@/models/Device";
import { NotificationModel } from "@/models/Notification";
import { ParentalRuleModel } from "@/models/ParentalRule";

const patchDeviceSchema = z.object({
  deviceName: z.string().trim().min(1).max(100).optional(),
  action: z.enum(["reregister"]).optional(),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id } = await context.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new HttpError(400, "INVALID_ID", "Invalid device ID.");
    }

    const device = await DeviceModel.findOne({
      _id: id,
      ownerId: user._id,
    }).lean();

    if (!device) {
      throw new HttpError(404, "DEVICE_NOT_FOUND", "Device not found.");
    }

    const [rule, todayReport] = await Promise.all([
      ParentalRuleModel.findOne({
        ownerId: user._id,
        deviceId: device._id,
      }).lean(),
      getDailyReport(user._id, user.timezone, { deviceId: id }),
    ]);

    return ok({
      device: {
        id: device._id.toString(),
        deviceName: device.deviceName,
        operatingSystem: device.operatingSystem,
        agentVersion: device.agentVersion,
        lastSeen: device.lastSeen ? device.lastSeen.toISOString() : null,
        status: computeLiveDeviceStatus(device),
        monitoringPaused: device.monitoringPaused,
        revokedAt: device.revokedAt ? device.revokedAt.toISOString() : null,
        createdAt: device.createdAt.toISOString(),
      },
      rule: rule
        ? {
            id: rule._id.toString(),
            dailyScreenTimeLimitSeconds: rule.dailyScreenTimeLimitSeconds,
            warningThresholdPercent: rule.warningThresholdPercent,
            allowedSchedule: rule.allowedSchedule,
            notificationsEnabled: rule.notificationsEnabled,
          }
        : null,
      todayReport,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id } = await context.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new HttpError(400, "INVALID_ID", "Invalid device ID.");
    }

    const body = await request.json();
    const parsed = patchDeviceSchema.parse(body);

    const device = await DeviceModel.findOne({
      _id: id,
      ownerId: user._id,
    });
    if (!device) {
      throw new HttpError(404, "DEVICE_NOT_FOUND", "Device not found.");
    }

    if (parsed.deviceName) {
      device.deviceName = parsed.deviceName;
      await device.save();
    }

    let pairing: { code: string; formattedCode: string; expiresAt: string } | null =
      null;
    if (parsed.action === "reregister") {
      pairing = await createPairingCodeForOwner(user._id, {
        deviceName: device.deviceName,
        targetDeviceId: device._id.toString(),
      });
    }

    return ok({
      device: {
        id: device._id.toString(),
        deviceName: device.deviceName,
        status: computeLiveDeviceStatus(device),
      },
      pairing,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id } = await context.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new HttpError(400, "INVALID_ID", "Invalid device ID.");
    }

    const device = await DeviceModel.findOne({
      _id: id,
      ownerId: user._id,
    });
    if (!device) {
      throw new HttpError(404, "DEVICE_NOT_FOUND", "Device not found.");
    }

    if (device.status !== "revoked") {
      const now = new Date();
      // Rotate token hash so the old credential can never authenticate again
      device.status = "revoked";
      device.revokedAt = now;
      device.deviceTokenHash = sha256(
        `revoked:${device._id.toString()}:${generateSecureToken(16)}`
      );
      await device.save();

      await AuditEventModel.create({
        ownerId: user._id,
        deviceId: device._id,
        action: "device_revoked",
        summary: `Revoked device "${device.deviceName}".`,
      });

      await NotificationModel.findOneAndUpdate(
        {
          ownerId: user._id,
          deviceId: device._id,
          type: "device_revoked",
          dateKey: `${device._id.toString()}:${now.toISOString().slice(0, 16)}`,
        },
        {
          $setOnInsert: {
            title: "Device Revoked",
            message: `Access for "${device.deviceName}" has been revoked. You can re-register it anytime.`,
            read: false,
          },
        },
        { upsert: true }
      );
    }

    return ok({
      revoked: true,
      deviceId: device._id.toString(),
      status: "revoked",
    });
  } catch (error) {
    return handleApiError(error);
  }
}
