# FamilyWatch — Transparent Windows Parental Monitoring System

FamilyWatch is a full-stack, privacy-conscious parental screen-time monitoring MVP consisting of a **Next.js Parent Web Dashboard** (backed by **MongoDB Atlas** and **Mongoose**) and a **C# / .NET 8 Windows Desktop Monitoring Agent**.

> **Transparency & Privacy First:** FamilyWatch never operates as stealth spyware. The Windows Agent displays a visible status indicator and system tray icon, clearly discloses what it collects, and **never** captures keystrokes, passwords, window titles, clipboard data, browser page contents, or screenshots.

---

## Project Structure

```text
familywatch/
├── apps/
│   ├── web/                       # Next.js App Router frontend & REST API
│   │   ├── app/                   # Pages & Route Handlers (/api/*, /dashboard/*)
│   │   ├── components/            # Reusable dashboard & shadcn/ui components
│   │   ├── lib/                   # Auth, DB, crypto, rate-limit, timezone & services
│   │   ├── models/                # Mongoose schemas & indexes
│   │   ├── scripts/seed.ts        # Development-only demo seed script
│   │   └── tests/                 # Vitest unit & MongoDB integration tests
│   └── windows-agent/             # C# / .NET 8 LTS Windows Desktop Agent
│       ├── FamilyWatch.Core/      # Cross-platform tracking, queue & API client
│       ├── FamilyWatch.Agent/     # WPF UI (7 screens) + Windows APIs + Tray
│       ├── FamilyWatch.Tests/     # xUnit unit tests
│       └── FamilyWatch.Installer/ # Publish scripts, Inno Setup & WiX v4 MSI
│   └── android-agent/             # Kotlin + Jetpack Compose Android APK project
├── packages/
│   └── shared-types/              # Shared TypeScript API contracts
├── docs/
│   ├── ARCHITECTURE.md
│   ├── API.md
│   ├── WINDOWS-AGENT.md
│   └── SECURITY.md
├── .env.example
└── package.json
```

---

## Prerequisites

- **Node.js** 20+ (tested with v24.7.0) and **npm** 10+
- **MongoDB Atlas** cluster (or local MongoDB 7+)
- **.NET 8 SDK (LTS)** (for building/testing the Windows Agent; Windows 10/11 required to run the WPF desktop executable)

---

## Installation & Environment Setup

1. **Install workspace dependencies:**

```bash
npm install
```

2. **Configure environment variables:**

Copy `.env.example` to `apps/web/.env.local` (and optionally `.env` at root):

```bash
cp .env.example apps/web/.env.local
```

Set the required values:

| Variable | Required | Description |
| --- | --- | --- |
| `MONGODB_URI` | Yes | MongoDB Atlas connection string |
| `AUTH_SECRET` | Yes | Cryptographic secret (32+ random chars, e.g. `openssl rand -base64 32`) |
| `NEXT_PUBLIC_APP_URL` | Yes | Public URL of the web dashboard (e.g. `http://localhost:3000`) |
| `CLOUDINARY_CLOUD_NAME` | No | Optional Cloudinary scaffold (not required for MVP) |
| `CLOUDINARY_API_KEY` | No | Optional Cloudinary API key |
| `CLOUDINARY_API_SECRET` | No | Optional Cloudinary API secret |

---

## Running the Parent Dashboard & Backend

```bash
# Development server
npm run dev

# Production build & start
npm run build
npm run start
```

Open `http://localhost:3000`.

### Seeding Demo Data (Development Only)

Ensure `MONGODB_URI` and `AUTH_SECRET` are set in `apps/web/.env.local` (or exported in your shell), then run:

```bash
npm run seed
```

This creates an isolated demo parent account (`demo@familywatch.app` / `DemoParent123!` by default, or `DEMO_SEED_PASSWORD` if set), a sample Windows device, 7 days of usage data, daily summaries, and a sample screen-time rule.

---

## Building & Running the Windows Agent

On Windows 10 or Windows 11 (with .NET 8 SDK):

```powershell
# Run cross-platform unit tests
dotnet test apps/windows-agent/FamilyWatch.sln

# Run the WPF desktop agent directly
dotnet run --project apps/windows-agent/FamilyWatch.Agent/FamilyWatch.Agent.csproj

# Build a self-contained single-file Windows x64 executable
cd apps/windows-agent/FamilyWatch.Installer
.\publish-win-x64.ps1
```

To create a Windows installer (`.exe` via Inno Setup or `.msi` via WiX v4), see [`docs/WINDOWS-AGENT.md`](docs/WINDOWS-AGENT.md).

---

## Device Pairing Workflow

1. Sign in to the Parent Dashboard and navigate to **Devices**.
2. Click **Add Device**, enter a friendly name (e.g. *Alex's Study Laptop*), and click **Generate Pairing Code**.
3. Open **FamilyWatch.Agent** on the child's Windows laptop and navigate to **2. Pair Device**.
4. Enter the Dashboard URL (e.g. `https://your-domain.vercel.app`) and the 8-character pairing code.
5. Once paired, the Agent displays **Monitoring Active** in both the main window and system tray and syncs usage every 60 seconds.

---

## Running Tests

```bash
# Web unit & MongoDB integration tests (requires TEST_MONGODB_URI or local mongod)
npm run test:web

# Windows Agent Core xUnit tests
npm run test:agent
```

---

## Deployment (Vercel + MongoDB Atlas)

1. Create a **MongoDB Atlas** database user and allow Vercel's network access (or configure Atlas PrivateLink / IP allowlist).
2. Import the repository into **Vercel** and set the **Root Directory** to `apps/web` (or configure monorepo build command `npm run build` from root).
3. Configure `MONGODB_URI`, `AUTH_SECRET`, and `NEXT_PUBLIC_APP_URL` in Vercel Project Environment Variables.
4. Deploy over HTTPS. Point the Windows Agent's **Server URL** to your production `https://...` domain.

---

## Troubleshooting

- **`AUTH_SECRET is missing or too short`**: Ensure `AUTH_SECRET` is at least 16 characters (32+ recommended) in `apps/web/.env.local`.
- **Agent reports `DEVICE_REVOKED`**: The parent revoked the device from the dashboard. Click **Re-register** on the revoked device in the dashboard and enter the new pairing code in the Agent.
- **Database connection fails**: Verify `MONGODB_URI` credentials and MongoDB Atlas IP access list.

---

## Additional Documentation

- [Architecture Overview](docs/ARCHITECTURE.md)
- [REST API Reference](docs/API.md)
- [Windows Monitoring Agent Guide](docs/WINDOWS-AGENT.md)
- [Security & Privacy Architecture](docs/SECURITY.md)
# familywatch
