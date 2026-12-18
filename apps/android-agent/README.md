# FamilyWatch Android Agent (Sideloadable APK)

A transparent, consented Android 8.0+ (`minSdk 26`, `targetSdk 35`) family safety & screen-time monitoring app written in Kotlin + Jetpack Compose.

## Features

- **Device Pairing**: Pairs with the FamilyWatch Parent Dashboard via 8-character one-time pairing code (`/api/pairing/complete`).
- **App Usage Tracking**: Uses Android's official `UsageStatsManager` (`PACKAGE_USAGE_STATS`) and syncs foreground app durations to `/api/agent/usage/sync`.
- **Consented Family Location Sharing**: Opt-in GPS/Network check-ins via `FusedLocationProviderClient` inside a visible Android Foreground Service (`/api/agent/location/sync`).
- **Transparent Controls**: Visible ongoing notification, Pause/Resume toggle, clear Privacy Disclosure, and Unpair Device button.

## Building the APK in Android Studio

Because this app is distributed directly to your family as an APK (outside Google Play), you can build and install it directly:

1. Install **Android Studio** (Ladybug or newer) with **Android SDK Platform 35**.
2. Open the folder `apps/android-agent` in Android Studio and let Gradle sync.
3. To build an APK for family phones:
   - **Quick test APK**: Menu **Build → Build Bundle(s) / APK(s) → Build APK(s)**.
   - **Signed Release APK** (recommended): Menu **Build → Generate Signed Bundle / APK → APK**, create a keystore, and build `release`.
   - Output APK path: `apps/android-agent/app/build/outputs/apk/debug/app-debug.apk` (or `release/app-release.apk`).

## Installing on Family Android Phones

1. Copy the `.apk` file to the phone (via USB, Google Drive, or AirDrop/Snapdrop) and tap to install (allow *"Install unknown apps"* when prompted).
2. Open **FamilyWatch** on the phone:
   - Enter your Dashboard URL (e.g. `https://echildsafety.vercel.app`) and the 8-character pairing code from **Dashboard → Devices → Add Device**.
   - Tap **Grant** next to **App Usage Access** and enable **FamilyWatch** in Android's *Usage access* screen.
   - Toggle **Share Family Location** on (if consented) and grant location access (choose **"Allow all the time"** in App Info → Permissions → Location so background safety check-ins continue).
