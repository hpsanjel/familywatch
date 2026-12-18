import mongoose from "mongoose";
import type {
  IdleSessionPayload,
  UsageSessionPayload,
} from "@familywatch/shared-types";
import {
  formatDateInTimezone,
  getDayBoundsUtc,
  isWithinAllowedSchedule,
} from "@/lib/timezone";
import { AppUsageModel } from "@/models/AppUsage";
import { DailySummaryModel } from "@/models/DailySummary";
import { DeviceModel, type IDevice } from "@/models/Device";
import { IdleSessionModel } from "@/models/IdleSession";
import { NotificationModel } from "@/models/Notification";
import { ParentalRuleModel } from "@/models/ParentalRule";
import { UserModel } from "@/models/User";

export function formatDurationBrief(seconds: number): string {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  if (hrs > 0) return `${hrs}h ${mins}m`;
  return `${mins}m`;
}

export async function rebuildDailySummary(
  ownerId: mongoose.Types.ObjectId,
  deviceId: mongoose.Types.ObjectId,
  utcDate: string
): Promise<void> {
  const { startUtc, endUtc } = getDayBoundsUtc(utcDate, "UTC");

  const [usageRecords, idleAgg] = await Promise.all([
    AppUsageModel.aggregate<{
      _id: { appName: string; processName: string; executableName: string };
      durationSeconds: number;
    }>([
      {
        $match: {
          ownerId,
          deviceId,
          date: utcDate,
        },
      },
      {
        $group: {
          _id: {
            appName: "$appName",
            processName: "$processName",
            executableName: "$executableName",
          },
          durationSeconds: { $sum: "$durationSeconds" },
        },
      },
      { $sort: { durationSeconds: -1 } },
    ]),
    IdleSessionModel.aggregate<{ totalIdleSeconds: number }>([
      {
        $match: {
          ownerId,
          deviceId,
          startedAt: { $gte: startUtc, $lt: endUtc },
        },
      },
      {
        $group: {
          _id: null,
          totalIdleSeconds: { $sum: "$durationSeconds" },
        },
      },
    ]),
  ]);

  const totalActiveSeconds = usageRecords.reduce(
    (sum, item) => sum + item.durationSeconds,
    0
  );
  const totalIdleSeconds = idleAgg[0]?.totalIdleSeconds ?? 0;
  const applicationBreakdown = usageRecords.map((item) => ({
    appName: item._id.appName,
    processName: item._id.processName,
    executableName: item._id.executableName,
    durationSeconds: item.durationSeconds,
  }));

  await DailySummaryModel.findOneAndUpdate(
    { ownerId, deviceId, date: utcDate },
    {
      $set: {
        totalActiveSeconds,
        totalIdleSeconds,
        applicationBreakdown,
      },
    },
    { upsert: true }
  );
}

export async function evaluateRulesForDevice(
  device: IDevice,
  referenceDate: Date = new Date()
) {
  const [owner, rule] = await Promise.all([
    UserModel.findById(device.ownerId).select("timezone").lean(),
    ParentalRuleModel.findOne({
      ownerId: device.ownerId,
      deviceId: device._id,
    }).lean(),
  ]);

  const timezone = owner?.timezone || "UTC";
  const todayStr = formatDateInTimezone(referenceDate, timezone);
  const { startUtc, endUtc } = getDayBoundsUtc(todayStr, timezone);

  const activeAgg = await AppUsageModel.aggregate<{ total: number }>([
    {
      $match: {
        ownerId: device.ownerId,
        deviceId: device._id,
        startedAt: { $gte: startUtc, $lt: endUtc },
      },
    },
    { $group: { _id: null, total: { $sum: "$durationSeconds" } } },
  ]);

  const totalActiveToday = activeAgg[0]?.total ?? 0;

  if (!rule) {
    return {
      hasRule: false,
      dailyLimitSeconds: null,
      remainingSeconds: null,
      warningThresholdPercent: 80,
      percentUsed: 0,
      isWarning: false,
      isLimitExceeded: false,
      withinAllowedSchedule: true,
    };
  }

  const limit = rule.dailyScreenTimeLimitSeconds;
  const percentUsed = Math.round((totalActiveToday / limit) * 100);
  const remainingSeconds = Math.max(0, limit - totalActiveToday);
  const isWarning = percentUsed >= rule.warningThresholdPercent;
  const isLimitExceeded = totalActiveToday >= limit;
  const withinAllowedSchedule = isWithinAllowedSchedule(
    referenceDate,
    timezone,
    rule.allowedSchedule
  );

  if (rule.notificationsEnabled) {
    if (isLimitExceeded) {
      await NotificationModel.findOneAndUpdate(
        {
          ownerId: device.ownerId,
          deviceId: device._id,
          type: "screen_time_limit",
          dateKey: todayStr,
        },
        {
          $setOnInsert: {
            title: "Daily Screen Time Limit Reached",
            message: `${device.deviceName} has reached its daily limit of ${formatDurationBrief(limit)} (${formatDurationBrief(totalActiveToday)} used today).`,
            read: false,
          },
        },
        { upsert: true }
      );
    } else if (isWarning) {
      await NotificationModel.findOneAndUpdate(
        {
          ownerId: device.ownerId,
          deviceId: device._id,
          type: "screen_time_warning",
          dateKey: todayStr,
        },
        {
          $setOnInsert: {
            title: "Screen Time Approaching Limit",
            message: `${device.deviceName} has used ${percentUsed}% (${formatDurationBrief(totalActiveToday)}) of its ${formatDurationBrief(limit)} daily limit.`,
            read: false,
          },
        },
        { upsert: true }
      );
    }

    if (!withinAllowedSchedule && !device.monitoringPaused) {
      await NotificationModel.findOneAndUpdate(
        {
          ownerId: device.ownerId,
          deviceId: device._id,
          type: "outside_schedule",
          dateKey: todayStr,
        },
        {
          $setOnInsert: {
            title: "Activity Outside Allowed Schedule",
            message: `${device.deviceName} recorded screen activity outside the configured allowed schedule.`,
            read: false,
          },
        },
        { upsert: true }
      );
    }
  }

  return {
    hasRule: true,
    dailyLimitSeconds: limit,
    remainingSeconds,
    warningThresholdPercent: rule.warningThresholdPercent,
    percentUsed,
    isWarning,
    isLimitExceeded,
    withinAllowedSchedule,
  };
}

export async function recordAgentHeartbeat(
  device: IDevice,
  payload: {
    operatingSystem: string;
    agentVersion: string;
    monitoringPaused: boolean;
  }
) {
  const now = new Date();
  const nextStatus = payload.monitoringPaused ? "paused" : "online";

  const updated = await DeviceModel.findByIdAndUpdate(
    device._id,
    {
      $set: {
        operatingSystem: payload.operatingSystem,
        agentVersion: payload.agentVersion,
        monitoringPaused: payload.monitoringPaused,
        status: nextStatus,
        lastSeen: now,
      },
    },
    { new: true }
  );

  const ruleStatus = await evaluateRulesForDevice(updated ?? device, now);
  return {
    status: nextStatus,
    lastSeen: now.toISOString(),
    ruleStatus,
  };
}

export async function syncDeviceUsageSessions(
  device: IDevice,
  sessions: UsageSessionPayload[]
) {
  const eventIds = sessions.map((s) => s.eventId);
  const existing = await AppUsageModel.find({
    deviceId: device._id,
    eventId: { $in: eventIds },
  })
    .select("eventId")
    .lean();

  const existingSet = new Set(existing.map((e) => e.eventId));
  const newSessions = sessions.filter((s) => !existingSet.has(s.eventId));

  let insertedCount = 0;
  const affectedDates = new Set<string>();

  if (newSessions.length > 0) {
    const docs = newSessions.map((s) => {
      const startedAt = new Date(s.startedAt);
      const endedAt = new Date(s.endedAt);
      const utcDate = formatDateInTimezone(startedAt, "UTC");
      affectedDates.add(utcDate);
      return {
        ownerId: device.ownerId,
        deviceId: device._id,
        eventId: s.eventId,
        appName: s.appName,
        processName: s.processName,
        executableName: s.executableName,
        startedAt,
        endedAt,
        durationSeconds: s.durationSeconds,
        date: utcDate,
      };
    });

    try {
      const inserted = await AppUsageModel.insertMany(docs, { ordered: false });
      insertedCount = inserted.length;
    } catch (err: unknown) {
      // Handle concurrent duplicate-key race gracefully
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

    for (const utcDate of affectedDates) {
      await rebuildDailySummary(device.ownerId, device._id, utcDate);
    }
  }

  await DeviceModel.findByIdAndUpdate(device._id, {
    $set: {
      lastSeen: new Date(),
      status: device.monitoringPaused ? "paused" : "online",
    },
  });

  const ruleStatus = await evaluateRulesForDevice(device);

  return {
    received: sessions.length,
    inserted: insertedCount,
    duplicatesSkipped: sessions.length - insertedCount,
    ruleStatus,
  };
}

export async function syncDeviceIdleSessions(
  device: IDevice,
  sessions: IdleSessionPayload[]
) {
  const eventIds = sessions.map((s) => s.eventId);
  const existing = await IdleSessionModel.find({
    deviceId: device._id,
    eventId: { $in: eventIds },
  })
    .select("eventId")
    .lean();

  const existingSet = new Set(existing.map((e) => e.eventId));
  const newSessions = sessions.filter((s) => !existingSet.has(s.eventId));

  let insertedCount = 0;
  const affectedDates = new Set<string>();

  if (newSessions.length > 0) {
    const docs = newSessions.map((s) => {
      const startedAt = new Date(s.startedAt);
      const endedAt = new Date(s.endedAt);
      affectedDates.add(formatDateInTimezone(startedAt, "UTC"));
      return {
        ownerId: device.ownerId,
        deviceId: device._id,
        eventId: s.eventId,
        startedAt,
        endedAt,
        durationSeconds: s.durationSeconds,
      };
    });

    try {
      const inserted = await IdleSessionModel.insertMany(docs, {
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

    for (const utcDate of affectedDates) {
      await rebuildDailySummary(device.ownerId, device._id, utcDate);
    }
  }

  await DeviceModel.findByIdAndUpdate(device._id, {
    $set: {
      lastSeen: new Date(),
      status: device.monitoringPaused ? "paused" : "online",
    },
  });

  return {
    received: sessions.length,
    inserted: insertedCount,
    duplicatesSkipped: sessions.length - insertedCount,
  };
}
