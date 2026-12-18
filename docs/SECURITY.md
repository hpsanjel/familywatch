# FamilyWatch Security & Privacy Architecture

## Authentication & Session Security

- **Password Storage**: Passwords are hashed using `bcryptjs` with a cost factor of 12. Plaintext passwords are never stored or logged.
- **Session Cookies**: Authenticated parent sessions use HS256-signed JWTs (`jose`) stored in `httpOnly`, `sameSite=lax`, `secure` (in production) cookies (`fw_session`).
- **Route Protection**: Next.js `middleware.ts` enforces authentication on `/dashboard/*` pages, and every protected Route Handler calls `requireAuth()` server-side.
- **Tenant Isolation**: Every MongoDB query for devices, usage, idle sessions, daily summaries, rules, notifications, and audit events is strictly scoped by `ownerId: user._id`.

## Device Credential & Pairing Security

- **One-Time Expiring Codes**: Pairing codes are 8 characters drawn from an unambiguous cryptographic alphabet (`crypto.randomBytes`), stored only as SHA-256 hashes, expire in 15 minutes, and are consumed atomically via `findOneAndUpdate`.
- **Hashed Device Tokens**: Upon pairing, the server issues a 256-bit random bearer token (`generateSecureToken(32)`), stores only its SHA-256 hash in `Device.deviceTokenHash`, and returns the raw token once to the Windows Agent.
- **Zero Client Trust**: Agent endpoints ignore any client-supplied `deviceId` and derive the authenticated device exclusively from `Authorization: Bearer <token>`.
- **Revocation**: Revoking or unpairing a device sets `status: "revoked"` and rotates `deviceTokenHash`, immediately rejecting future agent requests with `403 DEVICE_REVOKED`.

## Rate Limiting & Input Validation

- All API request bodies are validated with strict Zod schemas.
- Sliding-window rate limiting protects `/api/auth/register`, `/api/auth/login`, `/api/pairing/create`, `/api/pairing/complete`, and per-device `/api/agent/*` endpoints.
- Security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`) are configured in `next.config.ts`.

## Privacy-by-Design Guarantees

FamilyWatch is explicitly designed **not** to act as spyware or covert surveillance:
- **No keylogging** or password capture.
- **No window titles** (`MainWindowTitle` is never read or transmitted).
- **No hidden screenshots**, webcam capture, or microphone recording.
- **No clipboard monitoring** or browser DOM/history scraping.
- **Always visible**: The Windows Agent displays a persistent status badge and system tray icon at all times, and allows the user to inspect privacy disclosures or pause/unpair the device.
