# Aura — Liquid Glass App Store (Android)

Native Android shell around the **Aura** liquid-glass app store UI.
The entire frontend is bundled as an offline asset and rendered in a
hardware-accelerated WebView; only the optional "Fetched from GitHub"
feed uses the network (public GitHub Search API, with an offline fallback).

## Build

The APK is compiled by GitHub Actions on every push:

- Workflow: `.github/workflows/build-apk.yml`
- Artifact: `aura-app-store-debug-apk` (contains `app-debug.apk`)

No local Android SDK or Gradle installation is required.

## Project layout

    app/src/main/assets/www/   Aura frontend (HTML/CSS/JS + images)
    app/src/main/java/...      MainActivity (WebView shell)
    app/src/main/res/          Theme, launcher icon, strings
    .github/workflows/         CI that builds and uploads the APK

## App details

- Package: `com.anish.aura`
- Min Android: 7.0 (API 24)
- Target: Android 14 (API 34)
- Permissions: `INTERNET` only

## Install

Download the `app-debug.apk` artifact from the latest successful workflow
run and sideload it on an Android device (allow installation from unknown
sources when prompted).
