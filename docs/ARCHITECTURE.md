# FamilyWatch Architecture

## System Overview

FamilyWatch is a transparent, privacy-conscious parental screen-time monitoring system built as a monorepo with two primary runtime components and a shared contract package:

1. **Parent Web Dashboard (`apps/web`)**: Next.js App Router application serving both the SaaS parent UI and RESTful Route Handlers backed by MongoDB Atlas (Mongoose).
2. **Windows Monitoring Agent (`apps/windows-agent`)**: C# / .NET 8 LTS desktop application (`FamilyWatch.Agent` WPF + System Tray + `FamilyWatch.Core` domain library) running visibly on the child's Windows 10/11 device.
3. **Shared Types (`packages/shared-types`)**: TypeScript interfaces defining the REST API contract between the Windows Agent, backend, and frontend.

## Data Flow

```
┌───────────────────────────┐        HTTPS + Bearer Device Token       ┌──────────────────────────┐
│  Windows Agent (WPF)      │ ───────────────────────────────────────► │  Next.js Route Handlers  │
│  • GetForegroundWindow    │  POST /api/agent/heartbeat               │  • Zod Validation        │
│  • GetLastInputInfo (5m)  │  POST /api/agent/usage/sync              │  • SHA-256 Token Lookup  │
│  • Local JSON Queue       │  POST /api/agent/idle/sync               │  • Idempotent Upsert     │
└───────────────────────────┘                                          └────────────┬─────────────┘
                                                                                    │
                                                                                    ▼
┌───────────────────────────┐        HTTP-only Signed JWT Cookie       ┌──────────────────────────┐
│  Parent Web Dashboard     │ ◄──────────────────────────────────────► │  MongoDB Atlas           │
│  • Next.js App Router     │  /api/auth/*, /api/devices/*             │  • Users, Devices        │
│  • Recharts & Tailwind    │  /api/reports/*, /api/rules/*            │  • AppUsage, IdleSession │
└───────────────────────────┘                                          │  • DailySummary, Rules   │
                                                                       └──────────────────────────┘
```

## Database Schema (MongoDB / Mongoose)

- **`User`**: Parent account (`name`, `email`, `passwordHash`, `timezone`, `isDemo`).
- **`Device`**: Paired Windows laptop (`ownerId`, `deviceName`, `deviceTokenHash`, `operatingSystem`, `agentVersion`, `lastSeen`, `status`, `monitoringPaused`, `revokedAt`).
- **`PairingCode`**: Short-lived (15-minute), single-use SHA-256 hashed pairing code (`ownerId`, `targetDeviceId`, `deviceName`, `codeHash`, `expiresAt`, `usedAt`).
- **`AppUsage`**: Foreground application session (`ownerId`, `deviceId`, `eventId`, `appName`, `processName`, `executableName`, `startedAt`, `endedAt`, `durationSeconds`, `date`). Unique index on `(deviceId, eventId)` prevents duplicate records on retry.
- **`IdleSession`**: Computer inactivity periods >= 5 minutes (`ownerId`, `deviceId`, `eventId`, `startedAt`, `endedAt`, `durationSeconds`). Unique index on `(deviceId, eventId)`.
- **`DailySummary`**: Pre-aggregated daily totals (`ownerId`, `deviceId`, `date`, `totalActiveSeconds`, `totalIdleSeconds`, `applicationBreakdown`).
- **`ParentalRule`**: Advisory daily screen-time limit, warning threshold %, notification toggle, and allowed schedule (`ownerId`, `deviceId`, `dailyScreenTimeLimitSeconds`, `warningThresholdPercent`, `allowedSchedule`).
- **`AuditEvent` & `Notification`**: Security audit log and parent alerts.

## Timezone & Aggregation Strategy

- All timestamps are captured and stored in **UTC**.
- Daily and weekly reports (`GET /api/reports/daily`, `/api/reports/weekly`, `/api/reports/applications`) compute day boundaries in the parent's configured IANA timezone (`User.timezone`) using `getDayBoundsUtc`, ensuring DST-accurate local reporting.
