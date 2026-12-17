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

## Liquid Glass v3 (clear refractive, Android 10 compatible)

- **Baked liquid backdrop:** `js/shaders.js` renders a single static WebGL
  frame at startup (capped at 640 px wide, re-rendered only on resize) of
  high-contrast emerald liquid — dark valleys, luminous crests and specular
  ridges. It gives the clear glass real light/dark forms to show through.
  There is no `requestAnimationFrame` loop, pointer ripple or tilt tracking.
- **Shader-generated prismatic rim:** `js/liquid-glass.js` runs one custom
  WebGL1 fragment shader at 384×384 to bake a transparent-centre, chromatic
  edge-dispersion map (cool cyan/blue on one diagonal, warm amber/red on the
  other) and injects it as `--lg-caustics`. It runs once and works on
  Android 10 WebView.
- **Clear refractive surfaces:** every `.glass` surface is almost fully
  transparent (`rgba(4,18,13,.16)`) with no backdrop blur, no frost and no
  tiled noise texture. The glass look comes from a crisp specular white rim,
  thin cyan/amber inset fringes, diagonal gloss highlights and screen-blended
  edge caustics — so backgrounds stay sharp and visible through the glass.
- **Zero backdrop blur anywhere:** top bar, bottom dock, toast and cards all
  use clear glass styling (no `backdrop-filter`, no Android 12 `RenderEffect`
  / SDK 31 blur API).

## v1.2 bug fixes

- **Hardware Back** now walks through app views (history-backed SPA
  navigation) instead of closing Aura from any sub-screen.
- **Publish file picker** works on Android 10 WebView via
  `WebChromeClient.onShowFileChooser` + `onActivityResult` (was silently
  ignored before), and tapping the upload zone no longer re-triggers itself.
- **Search:** works from the top bar, syncs both inputs, records only
  explicit searches (Enter / chip / category), survives corrupt
  `localStorage`, and trending/recent chips return real results using
  word-start matching (no more "AI" matching "TrailFit").
- **Escaping:** GitHub-fetched and stored strings are HTML-escaped before
  rendering; corrupted saved state falls back cleanly.
- **Downloads:** overlay chrome is locked while downloading, completed
  installs refresh cards/badges immediately, and stale timers can't
  navigate over a newer screen.
- **Carousel:** dots and auto-rotation scroll to real slide offsets with
  the gap accounted for; glass rim/caustic layers no longer scroll away.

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
