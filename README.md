<p align="center">
  <img src="docs/icon.png" width="96" alt="VoltVault icon">
</p>

<h1 align="center">VoltVault</h1>

<p align="center">
  A local-first energy drink collection and caffeine tracker for Android and iOS.
</p>

<p align="center">
  <a href="https://github.com/FolDoma/volt-vault/releases"><img src="https://img.shields.io/github/v/release/FolDoma/volt-vault?include_prereleases" alt="Release"></a>
  <img src="https://img.shields.io/badge/platform-Android%20%7C%20iOS-lightgrey" alt="Platform">
</p>

<p align="center">
  <img src="docs/screenshots/vault-flow.png" width="200" alt="Vault">
  <img src="docs/screenshots/inspect.png" width="200" alt="Can inspect view">
  <img src="docs/screenshots/stats.png" width="200" alt="Stats">
  <img src="docs/screenshots/themes.png" width="200" alt="Themes">
</p>

## Features

### Collection & Vault
- Built-in catalog of 57 cans: 27 HELL, 23 Monster, 7 Red Bull, each with caffeine, sugar, calories, volume, flavor tags and barcodes.
- Five rarity tiers (Common to Legendary). Drinking a can repeatedly raises its mastery: standard, chrome, gold, holo.
- Cans render as die-cut stickers with three finishes (matte, rare, prismatic) chosen from rarity, series and mastery.
- Flow (circular gallery) and grid views, brand and sub-filters, search, sorting, and a hunt list of cans you still want.

### Scanning & Logging
- Barcode scanning through ML Kit on device, with an `html5-qrcode` fallback in the browser and manual code entry.
- Unknown barcodes can be linked to a catalog can, and the link is remembered.
- Quick-log for one-tap repeat drinks, plus a drink picker for logging without a barcode.
- Calendar view of past logs.

### Telemetry & Milestones
- Active caffeine curve: 5-hour half-life, 30-minute absorption ramp, and a sleep-safe time computed against a 50 mg threshold.
- Daily caffeine and sugar limits that you set, with color-coded progress.
- XP and levels, streak tracking, and 10 achievements (set completions, first scan, 7-day streak, Zero Hero, Night Owl, Century Club and others).
- Monthly and yearly recap cards rendered to canvas.

### Native & Local-First
- All data lives in IndexedDB (Dexie) on the device. No account, no server, no analytics.
- 8 themes (Original Claw, HELL Red, Red Bull Racing, Zero Ultra, Mango Loco, Pipeline Punch, Ultra Violet, Stealth Cyan), optional dynamic accent and animated backgrounds.
- Local notifications: a sleep-safe alert and a streak reminder at a time you pick.
- Synthesized Web Audio sound effects (no audio files) and haptics, each toggleable. Respects reduced-motion.
- Android only: home screen widget, launcher shortcuts (`voltvault://scan`, `voltvault://quick-log`), and a back-press stack that closes sheets before leaving the app.

## Download & Install

Builds come from the [`build-release.yml`](.github/workflows/build-release.yml) GitHub Actions workflow. Pushing a `v*` tag builds both platforms and attaches the files to a GitHub Release. The workflow can also be run manually, in which case the files are kept as Actions artifacts for 14 days.

**Android:** download `VoltVault-android.apk` from the [latest release](https://github.com/FolDoma/volt-vault/releases/latest) (or from a workflow run's artifacts) and install it. Allow installs from unknown sources when prompted. If signing secrets are not configured in the repository, the workflow produces a debug-signed APK.

**iOS:** download `VoltVault-ios-unsigned.ipa` and sideload it with [SideStore](https://sidestore.io), [AltStore](https://altstore.io) or [Sideloadly](https://sideloadly.io). The IPA is unsigned, so your sideloading tool signs it with your Apple ID.

## Local Development

Requires Node 22 (as used in CI).

```bash
npm install
npm run dev        # Vite dev server
npm run build      # tsc -b && vite build
npx cap sync android
npx cap sync ios
```

`npm run cap:sync` runs the build and then syncs Android. For Android, open `android/` in Android Studio or run `./gradlew assembleDebug` inside it (JDK 17). For iOS, run `pod install` in `ios/App` and open `App.xcworkspace` in Xcode.

## Tech Stack

- React 18, TypeScript, Vite, Tailwind CSS
- Capacitor 6 (Android, iOS) with ML Kit barcode scanning, local notifications, haptics, status bar and splash screen plugins
- Dexie (IndexedDB), Framer Motion, OGL, lucide-react
- Native Java code for the Android widget and its bridge plugin

## Disclaimer

VoltVault is an independent project and is not affiliated with or endorsed by Monster, HELL, or Red Bull; all brand names and trademarks belong to their owners.
