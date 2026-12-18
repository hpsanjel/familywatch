import { z } from "zod";
import { isValidTimeZone } from "./timezone";

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(100),
  email: z.string().trim().email("Enter a valid email address").max(254),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128, "Password is too long"),
  timezone: z
    .string()
    .trim()
    .default("UTC")
    .refine((tz) => isValidTimeZone(tz), "Invalid IANA timezone"),
});

export const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});

export const profileUpdateSchema = z
  .object({
    name: z.string().trim().min(2).max(100).optional(),
    timezone: z
      .string()
      .trim()
      .refine((tz) => isValidTimeZone(tz), "Invalid IANA timezone")
      .optional(),
    currentPassword: z.string().min(1).optional(),
    newPassword: z.string().min(8).max(128).optional(),
  })
  .refine(
    (data) => !(data.newPassword && !data.currentPassword),
    "Current password is required to set a new password."
  );

export const createPairingSchema = z.object({
  deviceName: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .optional(),
  targetDeviceId: z
    .string()
    .regex(/^[a-f\d]{24}$/i, "Invalid device ID")
    .optional(),
});

export const completePairingSchema = z.object({
  code: z.string().trim().min(6, "Pairing code is required").max(20),
  deviceName: z.string().trim().min(1).max(100).optional(),
  operatingSystem: z.string().trim().min(1).max(120).default("Windows"),
  agentVersion: z.string().trim().min(1).max(40).default("1.0.0"),
});

export const heartbeatSchema = z.object({
  operatingSystem: z.string().trim().min(1).max(120).default("Windows"),
  agentVersion: z.string().trim().min(1).max(40).default("1.0.0"),
  monitoringPaused: z.boolean().default(false),
});

export const usageSessionItemSchema = z
  .object({
    eventId: z.string().trim().min(4).max(128),
    appName: z.string().trim().min(1).max(150),
    processName: z.string().trim().min(1).max(150),
    executableName: z.string().trim().min(1).max(200),
    pageTitle: z.string().trim().min(1).max(240).optional(),
    startedAt: z.string().datetime({ offset: true }),
    endedAt: z.string().datetime({ offset: true }),
    durationSeconds: z.number().int().min(1).max(86400),
  })
  .refine(
    (item) => new Date(item.endedAt).getTime() >= new Date(item.startedAt).getTime(),
    "endedAt must be greater than or equal to startedAt"
  );

export const syncUsageSchema = z.object({
  sessions: z.array(usageSessionItemSchema).min(1).max(500),
});

export const idleSessionItemSchema = z
  .object({
    eventId: z.string().trim().min(4).max(128),
    startedAt: z.string().datetime({ offset: true }),
    endedAt: z.string().datetime({ offset: true }),
    durationSeconds: z.number().int().min(1).max(86400),
  })
  .refine(
    (item) => new Date(item.endedAt).getTime() >= new Date(item.startedAt).getTime(),
    "endedAt must be greater than or equal to startedAt"
  );

export const syncIdleSchema = z.object({
  sessions: z.array(idleSessionItemSchema).min(1).max(500),
});

export const locationPingItemSchema = z.object({
  eventId: z.string().trim().min(4).max(128),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  accuracyMeters: z.number().min(0).max(100000).optional(),
  batteryPercent: z.number().int().min(0).max(100).optional(),
  provider: z.enum(["gps", "network", "windows"]).default("gps"),
  recordedAt: z.string().datetime({ offset: true }),
});

export const syncLocationSchema = z.object({
  pings: z.array(locationPingItemSchema).min(1).max(100),
});

export const allowedScheduleSchema = z.object({
  enabled: z.boolean(),
  startHour: z.number().int().min(0).max(23),
  startMinute: z.number().int().min(0).max(59),
  endHour: z.number().int().min(0).max(23),
  endMinute: z.number().int().min(0).max(59),
  daysOfWeek: z.array(z.number().int().min(0).max(6)).max(7),
});

export const createRuleSchema = z.object({
  deviceId: z.string().regex(/^[a-f\d]{24}$/i, "Valid deviceId is required"),
  dailyScreenTimeLimitSeconds: z
    .number()
    .int()
    .min(300, "Minimum daily limit is 5 minutes (300 seconds)")
    .max(86400, "Maximum daily limit is 24 hours"),
  warningThresholdPercent: z.number().int().min(10).max(100).default(80),
  allowedSchedule: allowedScheduleSchema.optional(),
  notificationsEnabled: z.boolean().default(true),
});

export const updateRuleSchema = z.object({
  dailyScreenTimeLimitSeconds: z
    .number()
    .int()
    .min(300)
    .max(86400)
    .optional(),
  warningThresholdPercent: z.number().int().min(10).max(100).optional(),
  allowedSchedule: allowedScheduleSchema.optional(),
  notificationsEnabled: z.boolean().optional(),
});
