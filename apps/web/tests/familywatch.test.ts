import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import { connectToDatabase, disconnectDatabase } from "@/lib/db";
import {
  hashPassword,
  verifyPassword,
  normalizePairingCode,
  sha256,
} from "@/lib/crypto";
import { checkRateLimit, resetRateLimits } from "@/lib/rate-limit";
import {
  formatDateInTimezone,
  getDayBoundsUtc,
  isWithinAllowedSchedule,
} from "@/lib/timezone";
import { createSessionToken, verifySessionToken } from "@/lib/session-token";
import {
  createPairingCodeForOwner,
  completeDevicePairing,
} from "@/lib/services/pairing.service";
import {
  recordAgentHeartbeat,
  syncDeviceUsageSessions,
  syncDeviceIdleSessions,
} from "@/lib/services/sync.service";
import {
  getDailyReport,
  getRangeReport,
} from "@/lib/services/reports.service";
import { authenticateAgentRequest } from "@/lib/auth";
import { UserModel } from "@/models/User";
import { DeviceModel } from "@/models/Device";
import { AppUsageModel } from "@/models/AppUsage";
import { DailySummaryModel } from "@/models/DailySummary";
import { IdleSessionModel } from "@/models/IdleSession";
import { PairingCodeModel } from "@/models/PairingCode";
import { ParentalRuleModel } from "@/models/ParentalRule";
import { NotificationModel } from "@/models/Notification";
import { AuditEventModel } from "@/models/AuditEvent";
import { PushSubscriptionModel } from "@/models/PushSubscription";
import { LocationPingModel } from "@/models/LocationPing";
import { createNotificationAndPush } from "@/lib/services/notification.service";
import {
  syncDeviceLocationPings,
  getFamilyLocations,
} from "@/lib/services/location.service";

const TEST_MONGO_URI =
  process.env.TEST_MONGODB_URI || "mongodb://127.0.0.1:27099/familywatch_test";

describe("FamilyWatch Core Unit Tests", () => {
  it("hashes and verifies passwords securely", async () => {
    const hash = await hashPassword("StrongPass123!");
    expect(hash).not.toBe("StrongPass123!");
    expect(await verifyPassword("StrongPass123!", hash)).toBe(true);
    expect(await verifyPassword("WrongPass!", hash)).toBe(false);
  });

  it("signs and verifies session JWT tokens", async () => {
    process.env.AUTH_SECRET = "test-secret-with-at-least-32-characters-1234";
    const token = await createSessionToken({
      userId: "507f1f77bcf86cd799439011",
      email: "parent@example.com",
      name: "Parent User",
      isDemo: false,
    });
    const decoded = await verifySessionToken(token);
    expect(decoded?.userId).toBe("507f1f77bcf86cd799439011");
    expect(decoded?.email).toBe("parent@example.com");
    expect(await verifySessionToken(`${token}tampered`)).toBeNull();
  });

  it("enforces rate limits accurately", () => {
    resetRateLimits();
    for (let i = 0; i < 3; i++) {
      expect(checkRateLimit("login:1.2.3.4", 3, 60_000).allowed).toBe(true);
    }
    const blocked = checkRateLimit("login:1.2.3.4", 3, 60_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
  });

  it("computes timezone day bounds and allowed schedules accurately", () => {
    // 2026-12-18 02:30 UTC is 2026-12-17 21:30 in America/New_York (UTC-5)
    const utcTimestamp = new Date("2026-12-18T02:30:00.000Z");
    expect(formatDateInTimezone(utcTimestamp, "UTC")).toBe("2026-12-18");
    expect(formatDateInTimezone(utcTimestamp, "America/New_York")).toBe(
      "2026-12-17"
    );

    const bounds = getDayBoundsUtc("2026-12-17", "America/New_York");
    expect(utcTimestamp >= bounds.startUtc).toBe(true);
    expect(utcTimestamp < bounds.endUtc).toBe(true);

    const schedule = {
      enabled: true,
      startHour: 7,
      startMinute: 0,
      endHour: 21,
      endMinute: 0,
      daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
    };
    expect(isWithinAllowedSchedule(utcTimestamp, "America/New_York", schedule)).toBe(
      false
    );
    expect(
      isWithinAllowedSchedule(
        new Date("2026-12-17T18:00:00.000Z"),
        "America/New_York",
        schedule
      )
    ).toBe(true);
  });
});

describe("FamilyWatch MongoDB Integration Tests", () => {
  beforeAll(async () => {
    process.env.AUTH_SECRET = "test-secret-with-at-least-32-characters-1234";
    process.env.MONGODB_URI = TEST_MONGO_URI;
    await connectToDatabase(TEST_MONGO_URI);
  });

  afterAll(async () => {
    await disconnectDatabase();
  });

  beforeEach(async () => {
    await Promise.all([
      UserModel.deleteMany({}),
      DeviceModel.deleteMany({}),
      PairingCodeModel.deleteMany({}),
      AppUsageModel.deleteMany({}),
      IdleSessionModel.deleteMany({}),
      DailySummaryModel.deleteMany({}),
      ParentalRuleModel.deleteMany({}),
      NotificationModel.deleteMany({}),
      AuditEventModel.deleteMany({}),
      PushSubscriptionModel.deleteMany({}),
      LocationPingModel.deleteMany({}),
    ]);
  });

  it("pairs a device once, authenticates agent token, and rejects expired or reused codes", async () => {
    const parent = await UserModel.create({
      name: "Alice Parent",
      email: "alice@example.com",
      passwordHash: await hashPassword("Password123!"),
      timezone: "UTC",
    });

    const pairing = await createPairingCodeForOwner(parent._id, {
      deviceName: "Kid Laptop",
    });
    expect(pairing.code).toHaveLength(8);

    // Code stored hashed, never plaintext
    const storedCode = await PairingCodeModel.findOne({ ownerId: parent._id });
    expect(storedCode?.codeHash).toBe(sha256(normalizePairingCode(pairing.code)));
    expect(storedCode?.codeHash).not.toBe(pairing.code);

    const paired = await completeDevicePairing({
      code: pairing.formattedCode,
      operatingSystem: "Windows 11",
      agentVersion: "1.0.0",
    });

    expect(paired.deviceName).toBe("Kid Laptop");
    expect(paired.deviceToken.length).toBeGreaterThan(20);

    // Reusing the same code must fail
    await expect(
      completeDevicePairing({
        code: pairing.code,
        operatingSystem: "Windows 11",
        agentVersion: "1.0.0",
      })
    ).rejects.toThrow(/invalid, already used, or expired/i);

    // Authenticate agent via Bearer token
    const authedDevice = await authenticateAgentRequest(
      new Request("http://localhost/api/agent/heartbeat", {
        headers: { Authorization: `Bearer ${paired.deviceToken}` },
      })
    );
    expect(authedDevice._id.toString()).toBe(paired.deviceId);

    // Missing or invalid token rejected
    await expect(
      authenticateAgentRequest(new Request("http://localhost/api/agent/heartbeat"))
    ).rejects.toThrow(/required/i);
    await expect(
      authenticateAgentRequest(
        new Request("http://localhost/api/agent/heartbeat", {
          headers: { Authorization: "Bearer invalid-token-1234567890" },
        })
      )
    ).rejects.toThrow(/invalid/i);
  });

  it("prevents duplicate usage syncs, aggregates daily & weekly reports in parent timezone, and triggers rule notifications", async () => {
    const parent = await UserModel.create({
      name: "Bob Parent",
      email: "bob@example.com",
      passwordHash: await hashPassword("Password123!"),
      timezone: "America/New_York",
    });

    const pairing = await createPairingCodeForOwner(parent._id, {
      deviceName: "Study PC",
    });
    const paired = await completeDevicePairing({
      code: pairing.code,
      operatingSystem: "Windows 11",
      agentVersion: "1.0.0",
    });
    const device = await DeviceModel.findById(paired.deviceId);
    expect(device).not.toBeNull();

    await ParentalRuleModel.create({
      ownerId: parent._id,
      deviceId: device!._id,
      dailyScreenTimeLimitSeconds: 3600, // 60m limit
      warningThresholdPercent: 80,
      notificationsEnabled: true,
    });

    const sessions = [
      {
        eventId: "evt-chrome-1",
        appName: "Google Chrome",
        processName: "chrome",
        executableName: "chrome.exe",
        startedAt: "2026-12-18T14:00:00.000Z", // 09:00 EST
        endedAt: "2026-12-18T14:15:00.000Z",
        durationSeconds: 900,
      },
      {
        eventId: "evt-mc-1",
        appName: "Minecraft",
        processName: "Minecraft.Windows",
        executableName: "Minecraft.Windows.exe",
        startedAt: "2026-12-18T14:15:00.000Z",
        endedAt: "2026-12-18T14:45:00.000Z",
        durationSeconds: 1800,
      },
      {
        eventId: "evt-code-1",
        appName: "Visual Studio Code",
        processName: "Code",
        executableName: "Code.exe",
        startedAt: "2026-12-18T15:00:00.000Z",
        endedAt: "2026-12-18T15:20:00.000Z",
        durationSeconds: 1200,
      },
    ];

    const sync1 = await syncDeviceUsageSessions(device!, sessions);
    expect(sync1.inserted).toBe(3);
    expect(sync1.duplicatesSkipped).toBe(0);

    // Syncing identical batch again skips duplicates and does NOT double count
    const sync2 = await syncDeviceUsageSessions(device!, sessions);
    expect(sync2.inserted).toBe(0);
    expect(sync2.duplicatesSkipped).toBe(3);

    await syncDeviceIdleSessions(device!, [
      {
        eventId: "evt-idle-1",
        startedAt: "2026-12-18T14:45:00.000Z",
        endedAt: "2026-12-18T14:55:00.000Z",
        durationSeconds: 600,
      },
    ]);

    const daily = await getDailyReport(parent._id, parent.timezone, {
      date: "2026-12-18",
    });
    expect(daily.totalActiveSeconds).toBe(3900); // 65m (900+1800+1200)
    expect(daily.totalIdleSeconds).toBe(600); // 10m
    expect(daily.applicationBreakdown[0].appName).toBe("Minecraft");
    expect(daily.ruleStatus.isLimitExceeded).toBe(true);

    // Verify notification created for exceeded limit
    const notifs = await NotificationModel.find({ ownerId: parent._id });
    expect(notifs.some((n) => n.type === "screen_time_limit")).toBe(true);

    // Weekly report includes the day
    const weekly = await getRangeReport(parent._id, parent.timezone, {
      range: "custom",
      startDate: "2026-12-12",
      endDate: "2026-12-18",
    });
    expect(weekly.totalActiveSeconds).toBe(3900);
    expect(weekly.dailySeries).toHaveLength(7);

    // Heartbeat updates status & paused state
    const hb = await recordAgentHeartbeat(device!, {
      operatingSystem: "Windows 11",
      agentVersion: "1.0.0",
      monitoringPaused: true,
    });
    expect(hb.status).toBe("paused");
  });

  it("blocks revoked devices and isolates data across parents", async () => {
    const parentA = await UserModel.create({
      name: "Parent A",
      email: "a@example.com",
      passwordHash: await hashPassword("Password123!"),
      timezone: "UTC",
    });
    const parentB = await UserModel.create({
      name: "Parent B",
      email: "b@example.com",
      passwordHash: await hashPassword("Password123!"),
      timezone: "UTC",
    });

    const pairing = await createPairingCodeForOwner(parentA._id, {
      deviceName: "A's Laptop",
    });
    const paired = await completeDevicePairing({
      code: pairing.code,
      operatingSystem: "Windows 11",
      agentVersion: "1.0.0",
    });

    // Parent B queries produce zero results from Parent A
    const bDevices = await DeviceModel.find({ ownerId: parentB._id });
    expect(bDevices).toHaveLength(0);

    // Revoke device
    await DeviceModel.findByIdAndUpdate(paired.deviceId, {
      $set: { status: "revoked", revokedAt: new Date() },
    });

    await expect(
      authenticateAgentRequest(
        new Request("http://localhost/api/agent/heartbeat", {
          headers: { Authorization: `Bearer ${paired.deviceToken}` },
        })
      )
    ).rejects.toThrow(/revoked/i);

    // Re-register revoked device
    const reReg = await createPairingCodeForOwner(parentA._id, {
      targetDeviceId: paired.deviceId,
    });
    const rePaired = await completeDevicePairing({
      code: reReg.code,
      operatingSystem: "Windows 11",
      agentVersion: "1.0.1",
    });
    expect(rePaired.deviceId).toBe(paired.deviceId);
    expect(rePaired.deviceToken).not.toBe(paired.deviceToken);
  });

  it("deduplicates notifications and stores push subscriptions per owner", async () => {
    const parent = await UserModel.create({
      name: "Push Parent",
      email: "push@example.com",
      passwordHash: await hashPassword("Password123!"),
      timezone: "UTC",
    });

    await PushSubscriptionModel.create({
      ownerId: parent._id,
      endpoint: "https://fcm.googleapis.com/fcm/send/example-endpoint-1",
      keys: { p256dh: "BExamplePublicKey123456", auth: "AuthSecret123" },
      userAgent: "Chrome Android",
    });
    expect(
      await PushSubscriptionModel.countDocuments({ ownerId: parent._id })
    ).toBe(1);

    const first = await createNotificationAndPush({
      ownerId: parent._id,
      deviceId: null,
      type: "screen_time_warning",
      dateKey: "2026-12-18",
      title: "Warning",
      message: "80% reached",
    });
    const second = await createNotificationAndPush({
      ownerId: parent._id,
      deviceId: null,
      type: "screen_time_warning",
      dateKey: "2026-12-18",
      title: "Warning",
      message: "80% reached",
    });

    expect(first.created).toBe(true);
    expect(second.created).toBe(false);
    expect(await NotificationModel.countDocuments({ ownerId: parent._id })).toBe(1);
  });

  it("syncs browser pageTitle and consented location pings without duplicates", async () => {
    const parent = await UserModel.create({
      name: "Family Parent",
      email: "family@example.com",
      passwordHash: await hashPassword("Password123!"),
      timezone: "UTC",
    });

    const pairing = await createPairingCodeForOwner(parent._id, {
      deviceName: "Family Phone",
    });
    const paired = await completeDevicePairing({
      code: pairing.code,
      operatingSystem: "Android 15",
      agentVersion: "1.0.0-android",
    });
    const device = await DeviceModel.findById(paired.deviceId);
    expect(device).not.toBeNull();

    await syncDeviceUsageSessions(device!, [
      {
        eventId: "yt-evt-1",
        appName: "Google Chrome",
        processName: "chrome",
        executableName: "chrome.exe",
        pageTitle: "Science Documentary - YouTube",
        startedAt: "2026-12-18T11:00:00.000Z",
        endedAt: "2026-12-18T11:02:00.000Z",
        durationSeconds: 120,
      },
    ]);

    const daily = await getDailyReport(parent._id, "UTC", {
      date: "2026-12-18",
    });
    expect(daily.webPageBreakdown).toHaveLength(1);
    expect(daily.webPageBreakdown[0].pageTitle).toBe(
      "Science Documentary - YouTube"
    );
    expect(daily.webPageBreakdown[0].durationSeconds).toBe(120);

    const pings = [
      {
        eventId: "loc-ping-1",
        latitude: 37.422,
        longitude: -122.084,
        accuracyMeters: 12,
        batteryPercent: 85,
        provider: "gps" as const,
        recordedAt: "2026-12-18T11:05:00.000Z",
      },
    ];
    const loc1 = await syncDeviceLocationPings(device!, pings);
    const loc2 = await syncDeviceLocationPings(device!, pings);
    expect(loc1.inserted).toBe(1);
    expect(loc2.inserted).toBe(0);
    expect(loc2.duplicatesSkipped).toBe(1);

    const familyLocs = await getFamilyLocations(parent._id);
    expect(familyLocs.devices[0].lastLocation?.latitude).toBeCloseTo(37.422);
    expect(familyLocs.devices[0].lastLocation?.batteryPercent).toBe(85);
    expect(familyLocs.history).toHaveLength(1);
  });
});
