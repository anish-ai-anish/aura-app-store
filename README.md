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

## Liquid Glass v4 (real lens refraction, Android 10 compatible)

- **Bold black/silver liquid backdrop:** `js/shaders.js` renders the liquid
  shader once into an offscreen WebGL texture at startup (capped at 560 px
  wide, re-rendered only on resize): high-contrast silver-white liquid sheets,
  crests and specular ridges over near-black valleys.
- **True refraction pass:** the same script re-samples that baked backdrop
  through a custom WebGL1 rounded-lens shader for every visible `.glass` /
  `.glass-deep` surface. Each lens magnifies the backdrop slightly, bends it
  inward near the rim, and splits the sample into R/G/B offsets (chromatic
  dispersion), so bright ribbons visibly warp and fringe into cyan/amber
  colours through the glass. It runs only when you scroll, resize or the
  DOM/layout changes — never in a continuous animation loop.
- **Shader-generated prismatic rim:** `js/liquid-glass.js` bakes a
  transparent-centre chromatic edge-dispersion map (`--lg-caustics`) once at
  384×384 and injects it as a data URL.
- **Clear glass surfaces:** nearly transparent tint (`rgba(4,14,12,.17)`),
  crisp specular white rim, thin cyan/amber inset fringes, diagonal gloss
  highlights, no frost, no tiled noise and no global grain layer.
- **Zero backdrop blur anywhere:** no `backdrop-filter`, no Android 12
  `RenderEffect` / SDK 31 blur API; works on Android 10 WebView.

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
      js/shaders.js            baked liquid backdrop + lens refraction pass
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
