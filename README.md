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

## Liquid Glass v2 (Android 10 compatible)

- **Baked backdrop:** `js/shaders.js` renders the animated liquid shader as a
  single static WebGL frame at startup (capped at 640 px wide) and only
  re-renders on resize. There is no `requestAnimationFrame` loop, pointer
  ripple or tilt tracking.
- **Shader-generated glass optics:** `js/liquid-glass.js` runs a second custom
  fragment shader once at 384×384 to bake a rounded-lens caustic map with
  chromatic dispersion, then injects it into CSS as `--lg-caustics`. It uses
  plain WebGL1, so it runs in the Android 10 WebView.
- **Clear liquid glass surfaces:** Cards, lists and controls use CSS gradients,
  a chromatic rim and the baked caustic map — **no `backdrop-filter` on
  scrolling surfaces**, which keeps scrolling light on older GPUs.
- **Soft blur only where it counts:** The fixed top bar and bottom dock keep a
  live CSS backdrop blur (supported by Chromium WebView on Android 10). No
  Android 12 `RenderEffect` / SDK 31 blur API is used anywhere.

## Project layout

    app/src/main/assets/www/   Aura frontend (HTML/CSS/JS + images)
      js/shaders.js            one-shot baked liquid background
      js/liquid-glass.js       one-shot caustic/chromatic glass texture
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
