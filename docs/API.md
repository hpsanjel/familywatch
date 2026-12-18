# FamilyWatch REST API Specification

All responses follow a consistent JSON envelope:

```json
{ "ok": true, "data": { ... } }
```

Error responses:

```json
{ "ok": false, "error": { "code": "ERROR_CODE", "message": "Human readable message" } }
```

## Authentication Endpoints

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/api/auth/register` | Public (rate-limited) | Register a parent account and set `fw_session` cookie |
| `POST` | `/api/auth/login` | Public (rate-limited) | Authenticate parent and set `fw_session` cookie |
| `POST` | `/api/auth/logout` | Session | Clear `fw_session` cookie |
| `GET` | `/api/auth/session` | Optional Session | Return `{ authenticated, user }` |
| `PATCH` | `/api/auth/profile` | Parent Session | Update name, timezone, or password |

## Pairing & Device Management

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/api/pairing/create` | Parent Session | Generate 8-char single-use pairing code (15m TTL) |
| `POST` | `/api/pairing/complete` | Pairing Code | Exchange valid pairing code for `deviceId` and `deviceToken` |
| `POST` | `/api/devices/pair` | Pairing Code | Alias for `/api/pairing/complete` |
| `GET` | `/api/devices` | Parent Session | List parent's devices with computed live status |
| `GET` | `/api/devices/[id]` | Parent Session | Fetch device details, rule, and today's report |
| `PATCH` | `/api/devices/[id]` | Parent Session | Rename device or generate re-registration pairing code (`{ action: "reregister" }`) |
| `DELETE` | `/api/devices/[id]` | Parent Session | Revoke device and invalidate its token |

## Windows Agent Telemetry Endpoints

All `/api/agent/*` endpoints require `Authorization: Bearer <deviceToken>` and verify the token hash against `Device.deviceTokenHash` while rejecting revoked devices (`403 DEVICE_REVOKED`).

- **`POST /api/agent/heartbeat`**: Body `{ operatingSystem, agentVersion, monitoringPaused }`. Updates `lastSeen` and returns `{ status, lastSeen, ruleStatus }`.
- **`POST /api/agent/usage/sync`**: Body `{ sessions: [{ eventId, appName, processName, executableName, startedAt, endedAt, durationSeconds }] }`. Deduplicates by `(deviceId, eventId)`, rebuilds `DailySummary`, evaluates `ParentalRule`, and returns `{ received, inserted, duplicatesSkipped, ruleStatus }`.
- **`POST /api/agent/idle/sync`**: Body `{ sessions: [{ eventId, startedAt, endedAt, durationSeconds }] }`. Deduplicates by `(deviceId, eventId)` and rebuilds `DailySummary`.
- **`POST /api/agent/location/sync`**: Body `{ pings: [{ eventId, latitude, longitude, accuracyMeters, batteryPercent, provider, recordedAt }] }`. Deduplicates by `(deviceId, eventId)` and updates `Device.lastLocation`.
- **`POST /api/agent/unpair`**: Revokes the device token when initiated from the Windows or Android Agent UI.

## Reports, Location, Push, Rules, Notifications & Health

- `GET /api/reports/daily?date=YYYY-MM-DD&deviceId=...`
- `GET /api/reports/weekly?range=today|yesterday|7d|30d|custom&startDate=...&endDate=...&deviceId=...`
- `GET /api/reports/applications?range=...&deviceId=...&sortBy=duration|sessions|name&page=1&limit=25`
- `GET /api/location?deviceId=...`
- `GET /api/push/status`, `POST /api/push/subscribe`, `DELETE /api/push/subscribe`, `POST /api/push/test`
- `GET /api/rules`, `POST /api/rules`, `PUT /api/rules/[id]`
- `GET /api/notifications`, `PATCH /api/notifications`
- `GET /api/audit`
- `GET /api/health`
