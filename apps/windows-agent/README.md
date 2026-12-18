# FamilyWatch Windows Monitoring Agent

A transparent, privacy-conscious Windows 10/11 desktop monitoring application built with C# and .NET 8 LTS (WPF + Windows Desktop APIs).

## Architecture

- **`FamilyWatch.Core`** (`net8.0`): Cross-platform domain logic including `SessionTracker`, `SyncCoordinator`, `JsonFileSessionStore`, `AppNameNormalizer`, and `FamilyWatchApiClient`.
- **`FamilyWatch.Agent`** (`net8.0-windows`): WPF desktop UI with 7 screens (Welcome, Pair Device, Monitoring Status, Sync Status, Privacy Information, Pause Monitoring, Unpair Device), persistent system tray icon, `GetForegroundWindow` + `GetWindowThreadProcessId` + `GetLastInputInfo` Windows API integration, and `SessionSwitch` / `PowerModeChanged` lock & sleep handlers.
- **`FamilyWatch.Tests`** (`net8.0`): xUnit test suite covering app switching, 5-minute idle threshold without double counting, sleep/lock handling, restart recovery, and duplicate sync prevention.
- **`FamilyWatch.Installer`**: Windows `win-x64` self-contained publish script, Inno Setup script (`FamilyWatch.iss`), and WiX v4 MSI manifest (`Package.wxs`).

## Privacy Guarantees

The Windows Agent **never** reads window titles (`MainWindowTitle`), keystrokes, passwords, clipboard contents, browser page content, or screenshots. Only application/process/executable names, active timestamps, and idle duration are recorded. Monitoring is always visible in the window and system tray.

## Build & Run

```powershell
# Run unit tests (cross-platform)
dotnet test FamilyWatch.Tests/FamilyWatch.Tests.csproj

# Run WPF agent on Windows 10/11
dotnet run --project FamilyWatch.Agent/FamilyWatch.Agent.csproj

# Publish self-contained Windows executable
cd FamilyWatch.Installer
.\publish-win-x64.ps1
```
