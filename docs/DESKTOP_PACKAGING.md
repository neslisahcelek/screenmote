# ScreenMote Desktop Packaging & Release Runbook

This runbook covers building, signing, packaging, and releasing the **ScreenMote** Tauri 2 desktop companion for **Windows (Microsoft Store MSIX + NSIS `.exe`)** and **macOS (Universal `.dmg`)**.

---

## 1. Local Prerequisites

1. **Node.js 22+** and `npm ci`
2. **Rust toolchain (`rustup`)**:
   - Windows: install from https://rustup.rs and ensure Visual Studio Build Tools ("Desktop development with C++") are installed.
   - macOS: install `rustup` and Xcode Command Line Tools (`xcode-select --install`), then add both universal targets:
     ```bash
     rustup target add aarch64-apple-darwin x86_64-apple-darwin
     ```
3. **Generate production icon assets** from a `1024x1024` master PNG (or start with `extension/icons/icon-128.png` for development):
   ```bash
   npx @tauri-apps/cli@^2 icon path/to/screenmote-icon-1024.png
   ```
   This populates `src-tauri/icons/` (`32x32.png`, `128x128.png`, `128x128@2x.png`, `icon.ico`, `icon.icns`, and Windows Store tile logos).

---

## 2. Local Verification

Before tagging a release, always pass the ScreenMote quality & compliance gate:

```bash
npm run review
```

Then verify the Rust crate compiles and passes unit tests:

```bash
cd src-tauri
cargo test
```

To produce a local desktop installer:

```bash
# Windows (NSIS .exe)
npx @tauri-apps/cli@^2 build --target x86_64-pc-windows-msvc --bundles nsis

# macOS (Universal Apple Silicon + Intel .dmg)
npx @tauri-apps/cli@^2 build --target universal-apple-darwin --bundles dmg,app
```

---

## 3. Windows: Microsoft Store MSIX (Free Code Signing, Zero SmartScreen)

Publishing through the **Microsoft Store** via MSIX gives ScreenMote **Microsoft-trusted code signing at no annual EV certificate cost** and eliminates Windows SmartScreen warnings.

### Step-by-Step

1. **Create your app in Microsoft Partner Center** (`partner.microsoft.com`):
   - Reserve the app name **ScreenMote**.
   - Under **Product Identity**, copy the exact **Package/Identity/Name** (`ScreenMote.Desktop`) and **Package/Identity/Publisher** (`CN=...`).
2. **Update `src-tauri/msix/AppxManifest.xml`**:
   - Replace `Publisher="CN=REPLACE-WITH-PARTNER-CENTER-PUBLISHER-ID"` with your Partner Center `CN=...` string.
   - Ensure `Version="X.Y.Z.0"` matches the 4-part MSIX format and increments with every submission.
3. **Build the MSIX**:
   - Trigger the GitHub Actions workflow (`Release Desktop (Windows & macOS)`) or run `MakeAppx.exe` locally from the Windows 10/11 SDK:
     ```powershell
     MakeAppx.exe pack /d src-tauri/target/msix-staging /p ScreenMote-x64.msix /o
     ```
4. **Submit to Partner Center**:
   - Upload `ScreenMote-x64.msix` (unsigned — Microsoft Store signs it during ingestion).
   - Provide a brief declaration for the `runFullTrust` restricted capability (required for local desktop system tray, display wake, and launching the user's default browser cleanly) and `privateNetworkClientServer` (required for the local Wi-Fi phone remote on port `3100`).
5. **Optional Direct `.exe` Signing**:
   - If you also distribute the NSIS `.exe` directly outside the Microsoft Store, configure Azure Trusted Signing or a code-signing certificate thumbprint in `src-tauri/tauri.conf.json` (`bundle.windows.certificateThumbprint`).

---

## 4. macOS: Universal `.dmg` Signing & Notarization

ScreenMote builds as a **Universal Binary** (`universal-apple-darwin`, macOS `12.0+`) supporting both Apple Silicon (`arm64`) and Intel (`x86_64`).

### Required GitHub Repository Secrets

Add the following secrets under **Settings -> Secrets and variables -> Actions** to enable automatic Apple code signing and notarization in CI:

| Secret | Description |
| --- | --- |
| `APPLE_CERTIFICATE` | Base64-encoded `.p12` export of your **Developer ID Application** certificate (`base64 -i cert.p12 \| pbcopy`) |
| `APPLE_CERTIFICATE_PASSWORD` | Password used when exporting the `.p12` file |
| `APPLE_SIGNING_IDENTITY` | Exact identity string, e.g. `Developer ID Application: Your Name (TEAMID)` |
| `APPLE_ID` | Apple Developer account email |
| `APPLE_PASSWORD` | App-specific password generated at `appleid.apple.com` |
| `APPLE_TEAM_ID` | 10-character Apple Developer Team ID |

### Manual Verification on macOS

After downloading a signed `.dmg`, verify Gatekeeper and notarization status:

```bash
spctl --assess --type open --context context:primary-signature -vv ScreenMote_1.0.0_universal.dmg
xcrun stapler validate ScreenMote_1.0.0_universal.dmg
```

---

## 5. Automated GitHub Actions Release Flow

The workflow in `.github/workflows/release-desktop.yml` runs automatically on any semantic version tag (`v*`) or manually via **Actions -> Release Desktop (Windows & macOS) -> Run workflow**:

```bash
git tag v1.0.0
git push origin v1.0.0
```

Pipeline stages:
1. **`quality-gate`** (`ubuntu-latest`): Runs `npm ci` and `npm run review` (Golden Rules, Zero Leakage security audit, Commercial Store compliance, TypeScript check, Vitest suite, and production build).
2. **`build-desktop`** (`windows-latest` & `macos-latest`): Installs Rust, generates missing Tauri icons, runs `cargo test`, builds NSIS `.exe` + Microsoft Store `.msix` (Windows) and Universal `.dmg` (macOS), and uploads artifacts.
3. **`publish-release`** (tag pushes only): Creates a draft GitHub Release with generated release notes and attaches `.exe`, `.msix`, and `.dmg` assets.

---

## 6. Store Compliance & Architecture Checklist

- **Personal Browser Profile Preserved**: ScreenMote opens `http://localhost:3100` exclusively via the OS default browser handler (`tauri-plugin-opener`) without custom profile overrides or terminating existing browser processes.
- **Commercial Store Cleanliness**: Zero unofficial streaming links, zero ad-skipping logic, and least-privilege Tauri v2 capabilities (`core:default`, `opener:default`, `autostart:default`).
- **Local-First Networking**: Local HTTP/WebSocket server listens on port `3100` (`screenmote.local`) and accepts private LAN/localhost traffic only.
