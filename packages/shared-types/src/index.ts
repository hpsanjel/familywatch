export type DeviceStatus = "online" | "offline" | "paused" | "revoked";

export interface AllowedSchedule {
  enabled: boolean;
  startHour: number;
  startMinute: number;
  endHour: number;
  endMinute: number;
  daysOfWeek: number[]; // 0 = Sunday ... 6 = Saturday
}

export interface UsageSessionPayload {
  eventId: string;
  appName: string;
  processName: string;
  executableName: string;
  pageTitle?: string;
  startedAt: string; // ISO-8601 UTC
  endedAt: string;   // ISO-8601 UTC
  durationSeconds: number;
}

export interface LocationPingPayload {
  eventId: string;
  latitude: number;
  longitude: number;
  accuracyMeters?: number;
  batteryPercent?: number;
  provider?: "gps" | "network" | "windows";
  recordedAt: string; // ISO-8601 UTC
}

export interface IdleSessionPayload {
  eventId: string;
  startedAt: string; // ISO-8601 UTC
  endedAt: string;   // ISO-8601 UTC
  durationSeconds: number;
}

export interface AgentHeartbeatPayload {
  operatingSystem: string;
  agentVersion: string;
  monitoringPaused: boolean;
  currentAppName?: string;
}

export interface PairingCompleteRequest {
  code: string;
  deviceName?: string;
  operatingSystem: string;
  agentVersion: string;
}

export interface PairingCompleteResponse {
  deviceId: string;
  deviceToken: string;
  deviceName: string;
  syncIntervalSeconds: number;
}

export interface ApplicationBreakdownItem {
  appName: string;
  processName: string;
  executableName: string;
  durationSeconds: number;
  percentage?: number;
}

export interface DailyReportResponse {
  date: string;
  timezone: string;
  totalActiveSeconds: number;
  totalIdleSeconds: number;
  applicationBreakdown: ApplicationBreakdownItem[];
  ruleStatus: {
    hasRule: boolean;
    dailyLimitSeconds: number | null;
    remainingSeconds: number | null;
    warningThresholdPercent: number;
    percentUsed: number;
    isWarning: boolean;
    isLimitExceeded: boolean;
    withinAllowedSchedule: boolean;
  };
}
