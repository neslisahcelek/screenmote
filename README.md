# 📺 ScreenMote

Turn any HDMI-connected PC & TV into a sleek, fast Smart TV controlled from your phone over local Wi-Fi — **keeping your own browser logins, passwords, and extensions intact.**

> **Commercial Repository (Private):** Clean, store-compliant codebase for `screenmote.com` / `screenmote.app`. Completely isolated from personal configurations.

## ✨ Core Features
- **10-Foot Smart TV Launcher (`/tv`):** Stageshow Bento Grid layout, spatial navigation, light/dark themes, EN/TR localization, and QR code pairing.
- **Zero-Install Phone Remote (`/remote`):** 60 FPS wireless trackpad, two-finger & thumb-strip scroll, media shortcuts, YouTube link/search launcher, and D-Pad controls.
- **Personal Browser Profile Safe:** Never creates isolated `--user-data-dir` profiles and never force-kills Chrome.
- **Episode Progress Sync:** Clean Manifest V3 browser extension (`extension/`) tracks your place across supported streaming services and any custom site you choose to enable.
- **Physical Smart TV Network Control:** Local Wi-Fi Smart TV discovery, volume sync, source switching, and keep-awake.
- **100% Local & Private:** Strict RFC1918 LAN-only access, WebSocket Origin validation, 16 KB payload limit, and zero telemetry.

## 🚀 Development Quick Start

```powershell
npm install
Copy-Item .env.example .env
npm run dev
```

Default port is **`3100`** (`http://localhost:3100/tv` and `http://localhost:3100/remote`), configurable via `.env`.

### Optional Personal Shortcuts Bridge (Gitignored)
You can load personal custom shortcuts without touching source code by placing a JSON array in `data/custom-shortcuts.json` (gitignored) or setting `CUSTOM_SHORTCUTS_JSON` in `.env`.

## 🧪 Quality & Compliance Gates

```powershell
npm run review      # Runs Chrome profile, Security, Commercial Store Compliance, Typecheck, Tests & Build
npm run typecheck   # TypeScript verification
npm test            # Vitest test suite
npm run build       # Production client & server build
```
