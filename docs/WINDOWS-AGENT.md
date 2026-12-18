# FamilyWatch Windows Monitoring Agent

## Overview

`apps/windows-agent` contains the C# / .NET 8 LTS Windows monitoring application designed for Windows 10 and Windows 11.

## Projects

- **`FamilyWatch.Core`** (`net8.0`): Platform-agnostic tracking state machine (`SessionTracker`), local durable queue (`JsonFileSessionStore`), HTTP client (`FamilyWatchApiClient`), and batch sync coordinator (`SyncCoordinator`).
- **`FamilyWatch.Agent`** (`net8.0-windows`): WPF user interface with 7 screens, visible system tray icon (`NotifyIcon`), and Windows native P/Invoke monitors (`WindowsForegroundDetector`, `WindowsIdleTimeProvider`, `WindowsSystemMonitor`).
- **`FamilyWatch.Tests`** (`net8.0`): Cross-platform xUnit test suite.
- **`FamilyWatch.Installer`**: Publish script (`publish-win-x64.ps1`), Inno Setup (`FamilyWatch.iss`), and WiX v4 MSI (`Package.wxs`).

## Windows APIs & Permissions

- `user32.dll` `GetForegroundWindow()` & `GetWindowThreadProcessId()`: Identifies the active foreground process ID.
- `System.Diagnostics.Process.GetProcessById()`: Reads process and executable name only. **Never** reads `MainWindowTitle`.
- `user32.dll` `GetLastInputInfo()`: Measures milliseconds since last keyboard or mouse input. When idle duration reaches 5 minutes (300 seconds), active app tracking closes at the exact start of inactivity so idle time is never double-counted as active usage.
- `Microsoft.Win32.SystemEvents` (`SessionSwitch` & `PowerModeChanged`): Closes active sessions cleanly on Windows Lock (`Win+L`) and Sleep/Hibernate, resuming only after unlock/wake.
- Runs under standard user privileges (`PrivilegesRequired=lowest`); no administrator or kernel driver privileges are required.

## Agent UI Screens

1. **Welcome**: Overview of transparent monitoring and quick navigation.
2. **Pair Device**: Server URL, 8-character pairing code, and friendly device name.
3. **Monitoring Status**: Live badge ("Monitoring Active" / "Monitoring Paused" / "Idle"), current foreground app, session timer, and daily limit status.
4. **Sync Status**: Local pending queue count, last sync timestamp, configurable sync interval (15–600s), and manual "Sync Now".
5. **Privacy Information**: Clear disclosure of collected vs never-collected data.
6. **Pause Monitoring**: Explicit toggle to pause or resume tracking.
7. **Unpair Device**: Disconnects device and clears local credentials.
