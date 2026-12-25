# ScreenMote Polar.sh & Commercial Launch Runbook

This runbook covers setting up **Polar.sh** as ScreenMote's Merchant of Record (MoR), creating the 3 Pro licensing products that match `ProUpgradeModal.tsx` and `src/server/license.ts`, verifying `/api/license/*`, deploying `website/` on **Cloudflare Pages**, and pushing the initial GitHub release (`v1.0.0`).

---

## 1. Polar.sh Organization Setup (Turkey-Friendly Guide)

Because **Polar.sh** acts as a **Merchant of Record (MoR)**, it legally sells the license to the end customer, calculates and remits global VAT/GST/sales tax (EU, UK, US, etc.), issues customer receipts, and handles chargebacks. You do **not** need a US LLC or foreign entity to start selling.

### Step-by-Step

1. **Create an account & organization** at https://polar.sh (sign in with GitHub or email).
   - Set **Organization Name** to `ScreenMote` and slug to `screenmote`.
   - Set **Support Email** to `support@screenmote.com` (or your routed Cloudflare Email address).
   - Optionally add your logo and website (`https://screenmote.com`).
2. **Complete Payout & Identity Verification (Stripe Connect Express)**:
   - Go to **Finance → Payout Account** in your Polar.sh dashboard.
   - Polar.sh pays out creators in **Turkey** via **Stripe Connect Express** (you are eligible as an individual or Turkish company — even though direct Stripe Merchant accounts aren't available in TR, Stripe Connect Express payouts via Polar are supported).
   - Have ready:
     - Turkish government ID or passport (KYC verification).
     - Personal or company **TRY / USD IBAN** (or multi-currency receiving account) and Turkish tax ID (TCKN / VKN).
     - Local Turkish address matching your bank statement.
   - *Tax Note (TR):* Consult your mali müşavir (accountant) regarding recording Polar.sh payouts as **yazılım/hizmet ihracatı** (foreign service export) and whether your current status qualifies for **Genç Girişimci** or **%80 yazılım ihracatı istisnası** once payouts become recurring.
3. **Find your `POLAR_ORGANIZATION_ID`**:
   - Open **Settings → General** (or copy it from the URL/API settings).
   - Copy the UUID string (e.g. `00000000-0000-0000-0000-000000000000`). You will add this to `.env` in Section 3.
4. **Optional Sandbox Testing**:
   - Polar.sh offers a separate sandbox environment at https://sandbox.polar.sh for end-to-end checkout tests with test cards before going live.
   - Note: `src/server/license.ts` targets production `https://api.polar.sh/v1/customer-portal/license-keys` by default.

---

## 2. Create the 3 Exact Products & License Key Benefit

These 3 products match `src/client/components/ProUpgradeModal.tsx` and the plan inference logic in `src/server/license.ts` (`inferProPlan`).

### Step A — Create the Shared License Key Benefit

1. In Polar.sh, go to **Products → Benefits → New Benefit**.
2. Select type: **License Keys**.
3. Configure:
   - **Description**: `ScreenMote Pro License Key`
   - **Key Prefix**: `SM` (produces keys like `SM-XXXX-XXXX-XXXX`, matching `maskLicenseKey()` and `ProUpgradeModal.tsx` placeholder).
   - **Activations Limit**: `3` (recommended — lets one buyer activate desktop PC + laptop + spare install while preventing key sharing).
   - **Usage Limit**: leave unlimited.
   - **Deactivation**: allow customer deactivation from the Customer Portal / desktop app.

### Step B — Create the 3 Products

Go to **Products → New Product** for each tier and attach the **License Keys** benefit above. Set the optional benefit/product metadata `plan` value so `src/server/license.ts` resolves the exact plan explicitly (it also falls back automatically: `expires_at === null` → `pro_lifetime`, otherwise `pro_yearly`).

| Product Name | Billing Type | Price (USD) | Limit / Notes | Benefit Metadata `plan` |
| --- | --- | --- | --- | --- |
| **Early Lifetime Pro** | One-time | **$12.99** | Cap at **500 units** (or archive after launch). Attach License Keys benefit. | `pro_lifetime` |
| **Pro Annual** | Recurring (Yearly) | **$14.99 / yr** | Renews annually; Polar sets `expires_at` automatically. Attach License Keys benefit. | `pro_yearly` |
| **Pro Lifetime** | One-time | **$24.99** | Standard permanent license after Early Bird ends. Attach License Keys benefit. | `pro_lifetime` |

> [!TIP]
> For each product, copy its **Checkout Link** (`https://buy.polar.sh/polar_cl_...` or your organization checkout link) from **Products → Checkout Links**. You will wire these into `website/index.html` and the app's `checkoutUrl` prop in Section 4.

---

## 3. Configure `.env` & Test `/api/license/*`

### Step A — Add Server-Side Environment Variables

Edit your local `.env` (never commit `.env` — keep it gitignored; never put these keys in `src/client/`):

```env
POLAR_ORGANIZATION_ID=your-polar-organization-uuid
LICENSE_CACHE_SECRET=generate-a-long-random-hex-string
```

Generate a strong `LICENSE_CACHE_SECRET` in PowerShell:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

> [!NOTE]
> `LICENSE_CACHE_SECRET` is combined with machine salt to HMAC-SHA256 sign `data/license.json` (mode `0600`). Leaving it empty still works (falls back to machine salt), but setting it hardens local cache tamper protection.

### Step B — Start Server & Verify Endpoints

Start ScreenMote locally (`npm run dev` or your built server on `http://127.0.0.1:3100`). Run these checks in PowerShell:

```powershell
# 1. Check initial Free state
Invoke-RestMethod http://127.0.0.1:3100/api/license | ConvertTo-Json -Depth 5

# 2. Activate a real Polar.sh license key
Invoke-RestMethod -Method Post http://127.0.0.1:3100/api/license/activate `
  -ContentType "application/json" `
  -Body '{"key":"SM-XXXX-XXXX-XXXX","label":"Dev PC"}' | ConvertTo-Json -Depth 5

# 3. Revalidate against Polar.sh (updates lastValidatedAt & signed data/license.json)
Invoke-RestMethod -Method Post http://127.0.0.1:3100/api/license/revalidate | ConvertTo-Json -Depth 5

# 4. Deactivate (removes local data/license.json & best-effort releases activation on Polar.sh)
Invoke-RestMethod -Method Post http://127.0.0.1:3100/api/license/deactivate | ConvertTo-Json -Depth 5
```

### Step C — Verify 14-Day Offline Grace & Tamper Protection

1. After step 2 (active key), disconnect Wi-Fi/internet or block outbound traffic to `api.polar.sh`.
2. Restart the server and call `GET /api/license`:
   - `status` should report `"grace_offline"` and `isPro: true`.
   - `offlineGraceUntil` equals `lastValidatedAt + 14 days` (`OFFLINE_GRACE_MS`).
3. Call `POST /api/license/revalidate` while offline:
   - Transient network/5xx errors **preserve** the 14-day offline grace cache instead of wiping Pro access.
   - Explicit Polar rejections (`400`/`403`/`404` or revoked status) mark `status: "invalid"` and remove `data/license.json`.
4. Confirm raw keys never leak:
   - `GET /api/license` only returns `maskedKey` (e.g. `SM-••••-XXXX`), never the full key, `POLAR_ORGANIZATION_ID`, or `LICENSE_CACHE_SECRET`.

---

## 4. Deploy `website/` to Cloudflare Pages & Wire Checkout Links

`website/` contains pure static files (`index.html`, `styles.css`) — **no build command is required**.

### Step A — Wire Checkout Links

Before deploying, update `website/index.html`:
1. Point the **Early Lifetime ($12.99)** button (`ctaLife`) to your Polar.sh Early Lifetime checkout URL (e.g. `https://buy.polar.sh/polar_cl_EARLY`).
2. Point the **Annual ($14.99/yr)** button to your Polar.sh Pro Annual checkout URL.
3. Keep `support@screenmote.com` configured via **Cloudflare Email Routing** → your personal inbox.
4. Set the default `checkoutUrl` (or redirect `/pro` on your domain via Cloudflare Bulk Redirects / `_redirects`) to your active Polar.sh checkout link so `DEFAULT_CHECKOUT_URL = 'https://screenmote.com/pro'` in `ProUpgradeModal.tsx` works cleanly.

### Step B — Create Cloudflare Pages Project

1. Push the repository to GitHub (Section 5 below).
2. In the **Cloudflare Dashboard**, go to **Workers & Pages → Create → Pages → Connect to Git**.
3. Select the private `screenmote` repository and configure:
   - **Production branch**: `main`
   - **Framework preset**: `None`
   - **Build command**: *(leave empty)*
   - **Build output directory**: `website`
4. Click **Save and Deploy**.

### Step C — Attach Custom Domain (`screenmote.com` / `screenmote.app`)

1. Open the deployed Pages project → **Custom domains → Set up a custom domain**.
2. Enter `screenmote.com` (and optionally `www.screenmote.com` or `screenmote.app` as an alias/redirect).
3. If your domain DNS is already on Cloudflare, click **Activate domain** — Cloudflare creates the CNAME and provisions TLS automatically.
4. Optional: add a `website/_redirects` rule if you want `/pro` to forward straight to your Polar.sh Early Lifetime checkout URL:
   ```text
   /pro  https://buy.polar.sh/polar_cl_YOUR_EARLY_LIFETIME_LINK  302
   ```

---

## 5. GitHub Private Repo, Initial Push & `v1.0.0` Desktop Release

The local repository at `screenmote` is currently on branch `main` with no remote configured yet.

### Step A — Create Private Repository & Push Initial Commit

1. Create a **Private** repository named `screenmote` on GitHub (do **not** initialize with README, `.gitignore`, or license).
2. Double-check `.env` and `data/` are excluded by `.gitignore`, then commit and push:

```powershell
cd c:\Users\Nesli\Documents\GitHub\screenmote

git status --short
git add .
git commit -m "feat: initial ScreenMote commercial release"
git remote add origin https://github.com/<YOUR_GITHUB_USERNAME>/screenmote.git
git push -u origin main
```

### Step B — Trigger `release-desktop.yml` (`v1.0.0`)

`.github/workflows/release-desktop.yml` runs automatically on any `v*` tag push:

1. **`quality-gate`** (`ubuntu-latest`): runs `npm ci && npm run review`.
2. **`build-desktop`** (`windows-latest` & `macos-latest`): builds NSIS `.exe` + Microsoft Store `.msix` (Windows) and Universal `.dmg` (macOS), runs `cargo test`, and uploads artifacts.
3. **`publish-release`**: creates a **draft GitHub Release** with generated release notes and attaches `.exe`, `.msix`, and `.dmg`.

Before tagging, optionally add Apple signing secrets under **Settings → Secrets and variables → Actions** (see `docs/DESKTOP_PACKAGING.md` Section 4). Then tag and push:

```powershell
git tag v1.0.0
git push origin v1.0.0
```

Monitor the run under **GitHub → Actions → Release Desktop (Windows & macOS)**. Once green, review the draft release under **Releases**, add notes/screenshots, and click **Publish release**.
