import { loadMonorepoEnv } from "../lib/load-env";

loadMonorepoEnv();
import { connectToDatabase, disconnectDatabase } from "../lib/db";
import { generateSecureToken, hashPassword, sha256 } from "../lib/crypto";
import { formatDateInTimezone } from "../lib/timezone";
import { rebuildDailySummary } from "../lib/services/sync.service";
import { AppUsageModel } from "../models/AppUsage";
import { AuditEventModel } from "../models/AuditEvent";
import { DailySummaryModel } from "../models/DailySummary";
import { DeviceModel } from "../models/Device";
import { IdleSessionModel } from "../models/IdleSession";
import { NotificationModel } from "../models/Notification";
import { ParentalRuleModel } from "../models/ParentalRule";
import { UserModel } from "../models/User";

const DEMO_APPS = [
  {
    appName: "Google Chrome",
    processName: "chrome",
    executableName: "chrome.exe",
    baseMinutes: 42,
  },
  {
    appName: "Minecraft",
    processName: "Minecraft.Windows",
    executableName: "Minecraft.Windows.exe",
    baseMinutes: 35,
  },
  {
    appName: "Visual Studio Code",
    processName: "Code",
    executableName: "Code.exe",
    baseMinutes: 28,
  },
  {
    appName: "Microsoft Word",
    processName: "WINWORD",
    executableName: "WINWORD.EXE",
    baseMinutes: 22,
  },
  {
    appName: "Spotify",
    processName: "Spotify",
    executableName: "Spotify.exe",
    baseMinutes: 15,
  },
];

async function seed() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Seed script is for development/demo use only.");
  }

  await connectToDatabase();

  const demoEmail = "demo@familywatch.app";
  const demoPassword = process.env.DEMO_SEED_PASSWORD || "DemoParent123!";

  let user = await UserModel.findOne({ email: demoEmail });
  if (user) {
    // Clean existing demo records before re-seeding
    await Promise.all([
      AppUsageModel.deleteMany({ ownerId: user._id }),
      IdleSessionModel.deleteMany({ ownerId: user._id }),
      DailySummaryModel.deleteMany({ ownerId: user._id }),
      ParentalRuleModel.deleteMany({ ownerId: user._id }),
      NotificationModel.deleteMany({ ownerId: user._id }),
      AuditEventModel.deleteMany({ ownerId: user._id }),
      DeviceModel.deleteMany({ ownerId: user._id }),
    ]);
  } else {
    user = await UserModel.create({
      name: "Demo Parent (Sample)",
      email: demoEmail,
      passwordHash: await hashPassword(demoPassword),
      timezone: "UTC",
      isDemo: true,
    });
  }

  const demoToken = generateSecureToken(32);
  const device = await DeviceModel.create({
    ownerId: user._id,
    deviceName: "Demo - Alex's Windows 11 Laptop",
    deviceTokenHash: sha256(demoToken),
    operatingSystem: "Windows 11 Home 23H2",
    agentVersion: "1.0.0",
    lastSeen: new Date(),
    status: "online",
    monitoringPaused: false,
  });

  const now = new Date();
  const affectedDates = new Set<string>();

  for (let dayOffset = 6; dayOffset >= 0; dayOffset--) {
    const dayStart = new Date(
      Date.UTC(
        now.getUTCFullYear(),
        now.getUTCMonth(),
        now.getUTCDate() - dayOffset,
        14,
        0,
        0
      )
    );
    let cursorMs = dayStart.getTime();

    for (let i = 0; i < DEMO_APPS.length; i++) {
      const app = DEMO_APPS[i];
      const variance = ((dayOffset + i) % 3) * 6;
      const durationSeconds = (app.baseMinutes + variance) * 60;
      const startedAt = new Date(cursorMs);
      const endedAt = new Date(cursorMs + durationSeconds * 1000);
      const utcDate = formatDateInTimezone(startedAt, "UTC");
      affectedDates.add(utcDate);

      await AppUsageModel.create({
        ownerId: user._id,
        deviceId: device._id,
        eventId: `demo-usage-${dayOffset}-${i}`,
        appName: app.appName,
        processName: app.processName,
        executableName: app.executableName,
        startedAt,
        endedAt,
        durationSeconds,
        date: utcDate,
      });

      cursorMs = endedAt.getTime() + 120_000;
    }

    const idleStart = new Date(cursorMs);
    const idleDuration = 15 * 60;
    const idleEnd = new Date(cursorMs + idleDuration * 1000);
    await IdleSessionModel.create({
      ownerId: user._id,
      deviceId: device._id,
      eventId: `demo-idle-${dayOffset}`,
      startedAt: idleStart,
      endedAt: idleEnd,
      durationSeconds: idleDuration,
    });
  }

  for (const dateStr of affectedDates) {
    await rebuildDailySummary(user._id, device._id, dateStr);
  }

  await ParentalRuleModel.create({
    ownerId: user._id,
    deviceId: device._id,
    dailyScreenTimeLimitSeconds: 3 * 3600,
    warningThresholdPercent: 80,
    notificationsEnabled: true,
    allowedSchedule: {
      enabled: true,
      startHour: 7,
      startMinute: 0,
      endHour: 21,
      endMinute: 0,
      daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
    },
  });

  await AuditEventModel.create({
    ownerId: user._id,
    deviceId: device._id,
    action: "device_paired",
    summary: `Demo device "${device.deviceName}" seeded for preview.`,
  });

  await NotificationModel.create({
    ownerId: user._id,
    deviceId: device._id,
    type: "screen_time_warning",
    title: "Demo Notification: Screen Time Approaching Limit",
    message:
      "Demo - Alex's Windows 11 Laptop has reached 80% of its configured 3h daily screen-time limit.",
    dateKey: formatDateInTimezone(now, "UTC"),
    read: false,
  });

  console.log("Seeded demo data successfully:");
  console.log(`  Email:    ${demoEmail}`);
  console.log(`  Password: ${demoPassword}`);
  console.log(`  Device:   ${device.deviceName}`);

  await disconnectDatabase();
}

seed().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
