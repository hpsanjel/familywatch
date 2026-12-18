import mongoose from "mongoose";
import type { DeviceStatus } from "@familywatch/shared-types";
import {
  formatDateInTimezone,
  getDayBoundsUtc,
  isWithinAllowedSchedule,
  resolveDateRange,
} from "@/lib/timezone";
import { AppUsageModel } from "@/models/AppUsage";
import { DeviceModel } from "@/models/Device";
import { IdleSessionModel } from "@/models/IdleSession";
import { ParentalRuleModel } from "@/models/ParentalRule";

const ONLINE_THRESHOLD_MS = 3 * 60 * 1000; // 3 minutes

export function computeLiveDeviceStatus(device: {
  status: DeviceStatus;
  monitoringPaused?: boolean;
  lastSeen?: Date | string | null;
}): DeviceStatus {
  if (device.status === "revoked") return "revoked";
  if (device.monitoringPaused || device.status === "paused") return "paused";
  if (!device.lastSeen) return "offline";
  const lastSeenMs = new Date(device.lastSeen).getTime();
  return Date.now() - lastSeenMs <= ONLINE_THRESHOLD_MS
    ? "online"
    : "offline";
}

function buildDeviceFilter(
  ownerId: mongoose.Types.ObjectId,
  deviceId?: string | null
) {
  const filter: Record<string, unknown> = { ownerId };
  if (deviceId && mongoose.Types.ObjectId.isValid(deviceId)) {
    filter.deviceId = new mongoose.Types.ObjectId(deviceId);
  }
  return filter;
}

export async function getDailyReport(
  ownerId: mongoose.Types.ObjectId,
  timezone: string,
  options?: { date?: string | null; deviceId?: string | null }
) {
  const targetDate =
    options?.date && /^\d{4}-\d{2}-\d{2}$/.test(options.date)
      ? options.date
      : formatDateInTimezone(new Date(), timezone);

  const { startUtc, endUtc } = getDayBoundsUtc(targetDate, timezone);
  const matchFilter = {
    ...buildDeviceFilter(ownerId, options?.deviceId),
    startedAt: { $gte: startUtc, $lt: endUtc },
  };

  const [usageDocs, idleDocs, devices, rules] = await Promise.all([
    AppUsageModel.find(matchFilter).sort({ startedAt: -1 }).lean(),
    IdleSessionModel.find(matchFilter).lean(),
    DeviceModel.find({ ownerId }).lean(),
    ParentalRuleModel.find(buildDeviceFilter(ownerId, options?.deviceId)).lean(),
  ]);

  const appMap = new Map<
    string,
    {
      appName: string;
      processName: string;
      executableName: string;
      durationSeconds: number;
      sessions: number;
    }
  >();

  let totalActiveSeconds = 0;
  for (const doc of usageDocs) {
    totalActiveSeconds += doc.durationSeconds;
    const key = doc.executableName.toLowerCase();
    const existing = appMap.get(key);
    if (existing) {
      existing.durationSeconds += doc.durationSeconds;
      existing.sessions += 1;
    } else {
      appMap.set(key, {
        appName: doc.appName,
        processName: doc.processName,
        executableName: doc.executableName,
        durationSeconds: doc.durationSeconds,
        sessions: 1,
      });
    }
  }

  const totalIdleSeconds = idleDocs.reduce(
    (sum, doc) => sum + doc.durationSeconds,
    0
  );

  const applicationBreakdown = Array.from(appMap.values())
    .sort((a, b) => b.durationSeconds - a.durationSeconds)
    .map((entry) => ({
      ...entry,
      percentage:
        totalActiveSeconds > 0
          ? Math.round((entry.durationSeconds / totalActiveSeconds) * 1000) / 10
          : 0,
    }));

  const deviceNameMap = new Map(
    devices.map((d) => [d._id.toString(), d.deviceName])
  );

  const recentActivity = usageDocs.slice(0, 25).map((doc) => ({
    id: doc._id.toString(),
    deviceId: doc.deviceId.toString(),
    deviceName: deviceNameMap.get(doc.deviceId.toString()) || "Windows PC",
    appName: doc.appName,
    processName: doc.processName,
    executableName: doc.executableName,
    pageTitle: doc.pageTitle ?? null,
    startedAt: doc.startedAt.toISOString(),
    endedAt: doc.endedAt.toISOString(),
    durationSeconds: doc.durationSeconds,
  }));

  const webTitleMap = new Map<
    string,
    { pageTitle: string; appName: string; durationSeconds: number; sessions: number }
  >();
  for (const doc of usageDocs) {
    if (!doc.pageTitle) continue;
    const key = `${doc.appName}::${doc.pageTitle}`;
    const existing = webTitleMap.get(key);
    if (existing) {
      existing.durationSeconds += doc.durationSeconds;
      existing.sessions += 1;
    } else {
      webTitleMap.set(key, {
        pageTitle: doc.pageTitle,
        appName: doc.appName,
        durationSeconds: doc.durationSeconds,
        sessions: 1,
      });
    }
  }
  const webPageBreakdown = Array.from(webTitleMap.values())
    .sort((a, b) => b.durationSeconds - a.durationSeconds)
    .slice(0, 25);

  const primaryRule = rules[0] ?? null;
  const dailyLimitSeconds = primaryRule
    ? primaryRule.dailyScreenTimeLimitSeconds
    : null;
  const warningThresholdPercent = primaryRule
    ? primaryRule.warningThresholdPercent
    : 80;
  const percentUsed =
    dailyLimitSeconds && dailyLimitSeconds > 0
      ? Math.round((totalActiveSeconds / dailyLimitSeconds) * 100)
      : 0;
  const remainingSeconds =
    dailyLimitSeconds !== null
      ? Math.max(0, dailyLimitSeconds - totalActiveSeconds)
      : null;

  return {
    date: targetDate,
    timezone,
    totalActiveSeconds,
    totalIdleSeconds,
    applicationBreakdown,
    webPageBreakdown,
    recentActivity,
    ruleStatus: {
      hasRule: Boolean(primaryRule),
      dailyLimitSeconds,
      remainingSeconds,
      warningThresholdPercent,
      percentUsed,
      isWarning: Boolean(primaryRule && percentUsed >= warningThresholdPercent),
      isLimitExceeded: Boolean(
        dailyLimitSeconds !== null && totalActiveSeconds >= dailyLimitSeconds
      ),
      withinAllowedSchedule: primaryRule
        ? isWithinAllowedSchedule(
            new Date(),
            timezone,
            primaryRule.allowedSchedule
          )
        : true,
    },
  };
}

export async function getRangeReport(
  ownerId: mongoose.Types.ObjectId,
  timezone: string,
  options?: {
    range?: string | null;
    startDate?: string | null;
    endDate?: string | null;
    deviceId?: string | null;
  }
) {
  const { startDate, endDate, dates } = resolveDateRange(
    options?.range ?? "7d",
    timezone,
    options?.startDate,
    options?.endDate
  );

  const { startUtc } = getDayBoundsUtc(startDate, timezone);
  const { endUtc } = getDayBoundsUtc(endDate, timezone);

  const matchFilter = {
    ...buildDeviceFilter(ownerId, options?.deviceId),
    startedAt: { $gte: startUtc, $lt: endUtc },
  };

  const [usageDocs, idleDocs] = await Promise.all([
    AppUsageModel.find(matchFilter)
      .select("appName processName executableName startedAt durationSeconds")
      .lean(),
    IdleSessionModel.find(matchFilter)
      .select("startedAt durationSeconds")
      .lean(),
  ]);

  const dailyMap = new Map<
    string,
    { date: string; activeSeconds: number; idleSeconds: number }
  >();
  for (const d of dates) {
    dailyMap.set(d, { date: d, activeSeconds: 0, idleSeconds: 0 });
  }

  const appMap = new Map<
    string,
    {
      appName: string;
      processName: string;
      executableName: string;
      durationSeconds: number;
    }
  >();

  let totalActiveSeconds = 0;
  for (const doc of usageDocs) {
    totalActiveSeconds += doc.durationSeconds;
    const localDate = formatDateInTimezone(doc.startedAt, timezone);
    const dayEntry = dailyMap.get(localDate);
    if (dayEntry) {
      dayEntry.activeSeconds += doc.durationSeconds;
    }

    const key = doc.executableName.toLowerCase();
    const appEntry = appMap.get(key);
    if (appEntry) {
      appEntry.durationSeconds += doc.durationSeconds;
    } else {
      appMap.set(key, {
        appName: doc.appName,
        processName: doc.processName,
        executableName: doc.executableName,
        durationSeconds: doc.durationSeconds,
      });
    }
  }

  let totalIdleSeconds = 0;
  for (const doc of idleDocs) {
    totalIdleSeconds += doc.durationSeconds;
    const localDate = formatDateInTimezone(doc.startedAt, timezone);
    const dayEntry = dailyMap.get(localDate);
    if (dayEntry) {
      dayEntry.idleSeconds += doc.durationSeconds;
    }
  }

  const dailySeries = Array.from(dailyMap.values());
  const topApplications = Array.from(appMap.values())
    .sort((a, b) => b.durationSeconds - a.durationSeconds)
    .map((app) => ({
      ...app,
      percentage:
        totalActiveSeconds > 0
          ? Math.round((app.durationSeconds / totalActiveSeconds) * 1000) / 10
          : 0,
    }));

  const averageDailyActiveSeconds =
    dailySeries.length > 0
      ? Math.round(totalActiveSeconds / dailySeries.length)
      : 0;

  return {
    startDate,
    endDate,
    timezone,
    totalActiveSeconds,
    totalIdleSeconds,
    averageDailyActiveSeconds,
    dailySeries,
    topApplications,
  };
}

export async function getApplicationsReport(
  ownerId: mongoose.Types.ObjectId,
  timezone: string,
  options?: {
    range?: string | null;
    startDate?: string | null;
    endDate?: string | null;
    deviceId?: string | null;
    sortBy?: string | null;
    page?: number;
    limit?: number;
  }
) {
  const { startDate, endDate } = resolveDateRange(
    options?.range ?? "today",
    timezone,
    options?.startDate,
    options?.endDate
  );

  const { startUtc } = getDayBoundsUtc(startDate, timezone);
  const { endUtc } = getDayBoundsUtc(endDate, timezone);

  const matchFilter = {
    ...buildDeviceFilter(ownerId, options?.deviceId),
    startedAt: { $gte: startUtc, $lt: endUtc },
  };

  const usageDocs = await AppUsageModel.find(matchFilter)
    .select("appName processName executableName startedAt endedAt durationSeconds")
    .lean();

  const appMap = new Map<
    string,
    {
      appName: string;
      processName: string;
      executableName: string;
      durationSeconds: number;
      sessionCount: number;
      lastUsedAt: Date;
    }
  >();

  let totalActiveSeconds = 0;
  for (const doc of usageDocs) {
    totalActiveSeconds += doc.durationSeconds;
    const key = doc.executableName.toLowerCase();
    const existing = appMap.get(key);
    if (existing) {
      existing.durationSeconds += doc.durationSeconds;
      existing.sessionCount += 1;
      if (doc.endedAt > existing.lastUsedAt) {
        existing.lastUsedAt = doc.endedAt;
      }
    } else {
      appMap.set(key, {
        appName: doc.appName,
        processName: doc.processName,
        executableName: doc.executableName,
        durationSeconds: doc.durationSeconds,
        sessionCount: 1,
        lastUsedAt: doc.endedAt,
      });
    }
  }

  let items = Array.from(appMap.values()).map((entry) => ({
    appName: entry.appName,
    processName: entry.processName,
    executableName: entry.executableName,
    durationSeconds: entry.durationSeconds,
    sessionCount: entry.sessionCount,
    lastUsedAt: entry.lastUsedAt.toISOString(),
    percentage:
      totalActiveSeconds > 0
        ? Math.round((entry.durationSeconds / totalActiveSeconds) * 1000) / 10
        : 0,
  }));

  if (options?.sortBy === "name") {
    items = items.sort((a, b) => a.appName.localeCompare(b.appName));
  } else if (options?.sortBy === "sessions") {
    items = items.sort((a, b) => b.sessionCount - a.sessionCount);
  } else {
    items = items.sort((a, b) => b.durationSeconds - a.durationSeconds);
  }

  const page = Math.max(1, options?.page ?? 1);
  const limit = Math.min(100, Math.max(1, options?.limit ?? 25));
  const totalCount = items.length;
  const paginated = items.slice((page - 1) * limit, page * limit);

  return {
    startDate,
    endDate,
    timezone,
    totalActiveSeconds,
    totalApplications: totalCount,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(totalCount / limit)),
    applications: paginated,
  };
}
