import mongoose from "mongoose";
import type { LocationPingPayload } from "@familywatch/shared-types";
import { computeLiveDeviceStatus } from "@/lib/services/reports.service";
import { DeviceModel, type IDevice } from "@/models/Device";
import { LocationPingModel } from "@/models/LocationPing";

export async function syncDeviceLocationPings(
  device: IDevice,
  pings: LocationPingPayload[]
) {
  const eventIds = pings.map((p) => p.eventId);
  const existing = await LocationPingModel.find({
    deviceId: device._id,
    eventId: { $in: eventIds },
  })
    .select("eventId")
    .lean();

  const existingSet = new Set(existing.map((e) => e.eventId));
  const newPings = pings.filter((p) => !existingSet.has(p.eventId));

  let insertedCount = 0;
  if (newPings.length > 0) {
    const docs = newPings.map((p) => ({
      ownerId: device.ownerId,
      deviceId: device._id,
      eventId: p.eventId,
      latitude: p.latitude,
      longitude: p.longitude,
      accuracyMeters: p.accuracyMeters ?? null,
      batteryPercent: p.batteryPercent ?? null,
      provider: p.provider ?? "gps",
      recordedAt: new Date(p.recordedAt),
    }));

    try {
      const inserted = await LocationPingModel.insertMany(docs, {
        ordered: false,
      });
      insertedCount = inserted.length;
    } catch (err: unknown) {
      if (
        typeof err === "object" &&
        err !== null &&
        "insertedDocs" in err &&
        Array.isArray((err as { insertedDocs?: unknown[] }).insertedDocs)
      ) {
        insertedCount = (err as { insertedDocs: unknown[] }).insertedDocs.length;
      } else {
        throw err;
      }
    }
  }

  const latestPing = pings
    .slice()
    .sort(
      (a, b) =>
        new Date(b.recordedAt).getTime() - new Date(a.recordedAt).getTime()
    )[0];

  const updateFields: Record<string, unknown> = {
    lastSeen: new Date(),
    status: device.monitoringPaused ? "paused" : "online",
  };

  if (
    latestPing &&
    (!device.lastLocation?.recordedAt ||
      new Date(latestPing.recordedAt).getTime() >=
        new Date(device.lastLocation.recordedAt).getTime())
  ) {
    updateFields.lastLocation = {
      latitude: latestPing.latitude,
      longitude: latestPing.longitude,
      accuracyMeters: latestPing.accuracyMeters ?? null,
      batteryPercent: latestPing.batteryPercent ?? null,
      provider: latestPing.provider ?? "gps",
      recordedAt: new Date(latestPing.recordedAt),
    };
  }

  await DeviceModel.findByIdAndUpdate(device._id, { $set: updateFields });

  return {
    received: pings.length,
    inserted: insertedCount,
    duplicatesSkipped: pings.length - insertedCount,
  };
}

export async function getFamilyLocations(
  ownerId: mongoose.Types.ObjectId,
  selectedDeviceId?: string | null
) {
  const devices = await DeviceModel.find({
    ownerId,
    status: { $ne: "revoked" },
  })
    .sort({ createdAt: -1 })
    .lean();

  const historyFilter: Record<string, unknown> = { ownerId };
  if (selectedDeviceId && mongoose.Types.ObjectId.isValid(selectedDeviceId)) {
    historyFilter.deviceId = new mongoose.Types.ObjectId(selectedDeviceId);
  }

  const historyDocs = await LocationPingModel.find(historyFilter)
    .sort({ recordedAt: -1 })
    .limit(40)
    .lean();

  const deviceNameMap = new Map(
    devices.map((d) => [d._id.toString(), d.deviceName])
  );

  return {
    devices: devices.map((d) => ({
      id: d._id.toString(),
      deviceName: d.deviceName,
      operatingSystem: d.operatingSystem,
      status: computeLiveDeviceStatus(d),
      lastSeen: d.lastSeen ? d.lastSeen.toISOString() : null,
      lastLocation: d.lastLocation
        ? {
            latitude: d.lastLocation.latitude,
            longitude: d.lastLocation.longitude,
            accuracyMeters: d.lastLocation.accuracyMeters ?? null,
            batteryPercent: d.lastLocation.batteryPercent ?? null,
            provider: d.lastLocation.provider ?? "gps",
            recordedAt: new Date(d.lastLocation.recordedAt).toISOString(),
          }
        : null,
    })),
    history: historyDocs.map((h) => ({
      id: h._id.toString(),
      deviceId: h.deviceId.toString(),
      deviceName: deviceNameMap.get(h.deviceId.toString()) || "Family Device",
      latitude: h.latitude,
      longitude: h.longitude,
      accuracyMeters: h.accuracyMeters ?? null,
      batteryPercent: h.batteryPercent ?? null,
      provider: h.provider,
      recordedAt: h.recordedAt.toISOString(),
    })),
  };
}
