# ScreenMote — App Store Connect & Google Play Review Kit

> Ready-to-paste submission notes engineered for smooth approval under **Apple App Store Review Guidelines 2.1, 3.1.1, 4.2, and 5.1.1** and **Google Play Console Policy & Data Safety**.

---

## 1. Apple App Store Connect — "Notes for Reviewer" (Copy & Paste)

```text
Thank you for reviewing ScreenMote!

ScreenMote is a universal local-network remote control and precision wireless trackpad app for Smart TVs and HDMI-connected PCs/Macs. No user account or cloud login is required.

=== 1. STANDALONE FUNCTIONALITY & COMPANION MODE (Guideline 2.1) ===
ScreenMote works in two modes over your local Wi-Fi network (RFC1918 LAN only):

Mode A — Standalone Smart TV Remote (No PC Required):
- Open the app on the same Wi-Fi network as any compatible Android TV / Google TV, Samsung, LG, or Vestel/TiVo Smart TV.
- Tap "Scan Local Network" to discover compatible TVs via Bonjour/mDNS (_googlecast._tcp, _androidtvremote2._tcp) and control navigation, volume, media playback, and input switching directly from your iPhone.

Mode B — PC / Mac HDMI Smart TV Companion (Optional):
- Download the free ScreenMote Desktop Companion for Windows or macOS at:
  https://screenmote.com/download
- Launch ScreenMote Desktop on your PC/Mac connected to a TV or monitor.
- Scan the on-screen QR code (or select the auto-discovered `_screenmote._tcp` device) to immediately use the 60fps precision trackpad, two-finger scroll, media keys, system volume control, and 10-foot launcher.

Interactive Preview Mode for Reviewers (Without Hardware):
- If a physical Smart TV or PC is not on the review test network, tap "Try Interactive Demo" on the pairing screen to explore the full remote interface, 60fps trackpad gestures, CoreHaptics tactile feedback, and layout switching offline.

Demo Hardware Video:
- A complete 75-second uncut physical-device demonstration video showing iPhone discovery, Smart TV control, PC HDMI trackpad control, haptics, and In-App Purchase unlock is attached at:
  [INSERT UNLISTED YOUTUBE / VIMEO REVIEW DEMO LINK BEFORE SUBMISSION]

=== 2. NATIVE iOS CAPABILITIES (Guideline 4.2 — Minimum Functionality) ===
ScreenMote is built specifically for native iOS hardware integration beyond what a mobile browser can provide:
- Native CoreHaptics / Taptic Engine feedback on trackpad clicks, D-pad taps, volume ticks, and gesture snaps.
- Native Bonjour / mDNS local network discovery (NWBrowser) for zero-configuration pairing with `_screenmote._tcp`, `_googlecast._tcp`, and `_androidtvremote2._tcp`.
- iOS Share Extension ("Send to ScreenMote") to cast links from Safari or YouTube directly to the paired TV screen.
- Home Screen & Lock Screen Widgets for instant 1-tap play/pause, mute, and volume adjustments.

=== 3. IN-APP PURCHASES & SUBSCRIPTIONS (Guideline 3.1.1) ===
- All digital Pro upgrades inside the iOS app (ScreenMote Pro Annual and Lifetime Unlock) are processed exclusively via Apple In-App Purchase (StoreKit 2 via RevenueCat).
- There are no external payment links, checkout buttons, or alternative payment prompts anywhere inside the iOS binary.
- "Restore Purchases", Privacy Policy, and Terms of Use (EULA) are clearly accessible on the paywall and in Settings.

=== 4. LOCAL NETWORK PRIVACY (Guideline 5.1.1) ===
- Local network permission (`NSLocalNetworkUsageDescription`) is strictly used to discover and communicate with the user's own TVs and PC/Mac on the local Wi-Fi subnet.
- ScreenMote enforces `NSAllowsLocalNetworking = true` and `NSAllowsArbitraryLoads = false`.
- Zero cloud servers, zero analytics tracking, and zero personal data collection.
```

---

## 2. Pre-Submission Demo Video Checklist (Required for Guideline 2.1)

Record a single continuous **60–90 second video** on a real iPhone + physical TV/PC (no simulator recordings):

- [ ] **0:00–0:15 — Physical Setup & Launch:** Show the iPhone in hand facing the TV/PC screen on the same Wi-Fi network. Open ScreenMote and show the iOS Local Network permission prompt with its clear purpose string.
- [ ] **0:15–0:35 — Auto-Discovery & Pairing:** Show Bonjour/mDNS discovering the local TV / ScreenMote PC (`_screenmote._tcp` / `_androidtvremote2._tcp`) and pairing via 1 tap or QR scan.
- [ ] **0:35–0:55 — Live 60fps Trackpad & Remote Control:** Demonstrate real-time cursor movement on the TV screen, two-finger scrolling, Play/Pause, Volume up/down, and launching an official app tile (e.g. YouTube or Netflix).
- [ ] **0:55–1:10 — Native iOS Features:** Briefly demonstrate the Home Screen Widget or Share Extension ("Send to ScreenMote") and Light/Dark theme sync.
- [ ] **1:10–1:25 — StoreKit 2 IAP Flow:** Open Settings -> Upgrade to Pro, display transparent pricing (Annual & Lifetime), tap "Restore Purchases", and show Privacy Policy / Terms links.

---

## 3. Google Play Console — App Access & Data Safety Declaration

### App Access Instructions
- **All functionality is available without special login credentials.** ScreenMote does not require an account, email, or password.
- Reviewers can test standalone Smart TV LAN control with any Android TV / Google TV on the same Wi-Fi network, pair with the free ScreenMote Desktop Companion (`https://screenmote.com/download`), or tap **"Try Interactive Demo"** on the pairing screen to inspect the full UI without local hardware.

### Data Safety Form Summary
| Question | Declaration | Justification |
| :--- | :--- | :--- |
| Does your app collect or share any of the required user data types? | **No** | All device discovery, remote input, and trackpad events stay strictly inside the user's local RFC1918 Wi-Fi network. |
| Account creation required? | **No** | Zero-account local pairing (QR code / mDNS). |
| Billing & Monetization | **Google Play Billing Library v7** (via RevenueCat) | All in-app Pro subscriptions and Lifetime unlocks on Android use Google Play Billing exclusively. |
| Permissions Justification | `INTERNET`, `ACCESS_WIFI_STATE`, `CHANGE_WIFI_MULTICAST_STATE`, `VIBRATE` | Local LAN mDNS/NSD discovery of user's TV/PC and native haptic feedback on remote controls. |

---

## 4. Commercial Store Compliance Verification

- [x] Zero unofficial streaming sites or unverified video sources in default shortcuts, screenshots, or copy.
- [x] Zero ad-blocking or third-party playback-tampering scripts.
- [x] `NSAllowsArbitraryLoads` explicitly set to `false` on iOS (`NSAllowsLocalNetworking = true` only).
- [x] Android `usesCleartextTraffic="false"` globally with scoped `network_security_config`.
- [x] 100% StoreKit 2 (iOS) and Google Play Billing (Android) for in-app digital unlocks.
