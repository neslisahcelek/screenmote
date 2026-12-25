import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export type LicensePlan = 'free' | 'pro_yearly' | 'pro_lifetime';

export type LicenseStatus = 'free' | 'active' | 'grace_offline' | 'expired' | 'invalid';

export type ProFeature =
  | 'multi_brand_tv'
  | 'unlimited_shows'
  | 'unlimited_custom_shortcuts'
  | 'macros'
  | 'custom_themes'
  | 'wol';

export interface LicenseEntitlements {
  isPro: boolean;
  /** Maximum tracked shows allowed. `null` means unlimited. */
  maxTrackedShows: number | null;
  /** Maximum custom shortcuts allowed. `null` means unlimited. */
  maxCustomShortcuts: number | null;
  multiBrandTv: boolean;
  macros: boolean;
  customThemes: boolean;
  wakeOnLan: boolean;
}

export interface LicenseState {
  plan: LicensePlan;
  status: LicenseStatus;
  isPro: boolean;
  maskedKey: string | null;
  activationId: string | null;
  activatedAt: number | null;
  lastValidatedAt: number | null;
  expiresAt: number | null;
  offlineGraceUntil: number | null;
  entitlements: LicenseEntitlements;
  error?: string | null;
}

export interface LicenseOperationResult {
  ok: boolean;
  state: LicenseState;
  error?: string;
}

export interface LicenseManagerOptions {
  filePath?: string;
  organizationId?: string;
  cacheSecret?: string;
  apiBaseUrl?: string;
  offlineGraceMs?: number;
  fetchImpl?: typeof fetch;
  now?: () => number;
  machineSalt?: string;
}

export const OFFLINE_GRACE_MS = 14 * 24 * 60 * 60 * 1000;
export const POLAR_API_BASE_URL = 'https://api.polar.sh/v1/customer-portal/license-keys';
export const FREE_MAX_TRACKED_SHOWS = 2;
export const FREE_MAX_CUSTOM_SHORTCUTS = 6;

const FREE_ENTITLEMENTS: Readonly<LicenseEntitlements> = Object.freeze({
  isPro: false,
  maxTrackedShows: FREE_MAX_TRACKED_SHOWS,
  maxCustomShortcuts: FREE_MAX_CUSTOM_SHORTCUTS,
  multiBrandTv: false,
  macros: false,
  customThemes: false,
  wakeOnLan: false
});

const PRO_ENTITLEMENTS: Readonly<LicenseEntitlements> = Object.freeze({
  isPro: true,
  maxTrackedShows: null,
  maxCustomShortcuts: null,
  multiBrandTv: true,
  macros: true,
  customThemes: true,
  wakeOnLan: true
});

interface CachedLicensePayload {
  version: 1;
  plan: Exclude<LicensePlan, 'free'>;
  key: string;
  maskedKey: string;
  activationId: string | null;
  activatedAt: number;
  lastValidatedAt: number;
  expiresAt: number | null;
}

interface SignedLicenseCacheFile {
  payload: CachedLicensePayload;
  signature: string;
}

interface PolarLicenseKeyObject {
  id?: string;
  status?: string;
  expires_at?: string | null;
  plan?: string;
  benefit?: {
    description?: string;
    metadata?: Record<string, unknown>;
  };
  meta?: Record<string, unknown>;
}

interface PolarActivationOrValidateResponse extends PolarLicenseKeyObject {
  activation?: {
    id?: string;
  } | null;
  license_key?: PolarLicenseKeyObject;
  detail?: unknown;
  error?: string;
  message?: string;
}

export function getDefaultLicenseFilePath(): string {
  return path.resolve(process.cwd(), 'data', 'license.json');
}

export function getEntitlementsForPlan(isPro: boolean): LicenseEntitlements {
  return isPro ? { ...PRO_ENTITLEMENTS } : { ...FREE_ENTITLEMENTS };
}

/**
 * Masks a raw license key so the sensitive portion is never exposed to clients or logs.
 * Example: `SM-1234-5678-ABCD` -> `SM-••••-ABCD`
 */
export function maskLicenseKey(rawKey: string): string {
  const trimmed = rawKey.trim();
  if (!trimmed) return '••••';

  const parts = trimmed.split('-').filter((p) => p.length > 0);
  if (parts.length >= 2) {
    const prefix = parts[0].length <= 10 ? parts[0] : '';
    const lastPart = parts[parts.length - 1];
    const suffix = lastPart.length >= 4 ? lastPart.slice(-4) : trimmed.replace(/[^a-zA-Z0-9]/g, '').slice(-4);
    if (prefix && suffix && `${prefix}-${suffix}` !== trimmed) {
      return `${prefix}-••••-${suffix}`;
    }
    if (suffix && suffix.length < trimmed.length) {
      return `••••-${suffix}`;
    }
  }

  const compact = trimmed.replace(/\s+/g, '');
  if (compact.length <= 6) {
    return '••••';
  }
  return `••••-${compact.slice(-4)}`;
}

function buildMachineSalt(): string {
  return [os.hostname(), os.platform(), os.arch(), os.homedir()].join('|');
}

function canonicalPayloadString(payload: CachedLicensePayload): string {
  return JSON.stringify({
    version: payload.version,
    plan: payload.plan,
    key: payload.key,
    maskedKey: payload.maskedKey,
    activationId: payload.activationId,
    activatedAt: payload.activatedAt,
    lastValidatedAt: payload.lastValidatedAt,
    expiresAt: payload.expiresAt
  });
}

function isValidCachedPayload(value: unknown): value is CachedLicensePayload {
  if (!value || typeof value !== 'object') return false;
  const p = value as Record<string, unknown>;
  return (
    p.version === 1 &&
    (p.plan === 'pro_yearly' || p.plan === 'pro_lifetime') &&
    typeof p.key === 'string' &&
    p.key.trim().length > 0 &&
    typeof p.maskedKey === 'string' &&
    p.maskedKey.length > 0 &&
    (p.activationId === null || typeof p.activationId === 'string') &&
    typeof p.activatedAt === 'number' &&
    Number.isFinite(p.activatedAt) &&
    typeof p.lastValidatedAt === 'number' &&
    Number.isFinite(p.lastValidatedAt) &&
    (p.expiresAt === null || (typeof p.expiresAt === 'number' && Number.isFinite(p.expiresAt)))
  );
}

function parseTimestamp(value: string | null | undefined): number | null {
  if (!value) return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function extractPolarErrorMessage(body: unknown, fallback: string): string {
  if (!body || typeof body !== 'object') return fallback;
  const record = body as Record<string, unknown>;
  if (typeof record.detail === 'string' && record.detail.trim()) {
    return record.detail.trim();
  }
  if (Array.isArray(record.detail) && record.detail.length > 0) {
    const first = record.detail[0] as Record<string, unknown> | undefined;
    if (first && typeof first.msg === 'string' && first.msg.trim()) {
      return first.msg.trim();
    }
  }
  if (typeof record.message === 'string' && record.message.trim()) {
    return record.message.trim();
  }
  if (typeof record.error === 'string' && record.error.trim()) {
    return record.error.trim();
  }
  return fallback;
}

function inferProPlan(data: PolarActivationOrValidateResponse, expiresAt: number | null): Exclude<LicensePlan, 'free'> {
  const keyObj = data.license_key ?? data;
  const explicitPlan =
    keyObj.plan ??
    (typeof keyObj.meta?.plan === 'string' ? keyObj.meta.plan : undefined) ??
    (typeof keyObj.benefit?.metadata?.plan === 'string' ? keyObj.benefit.metadata.plan : undefined);

  if (explicitPlan === 'pro_yearly' || explicitPlan === 'yearly' || explicitPlan === 'annual') {
    return 'pro_yearly';
  }
  if (explicitPlan === 'pro_lifetime' || explicitPlan === 'lifetime') {
    return 'pro_lifetime';
  }

  return expiresAt === null ? 'pro_lifetime' : 'pro_yearly';
}

function isPolarGrantedStatus(status: string | undefined): boolean {
  if (!status) return true;
  const normalized = status.trim().toLowerCase();
  return normalized === 'granted' || normalized === 'active';
}

function isActivationNotRequiredError(statusCode: number, message: string): boolean {
  if (statusCode !== 400 && statusCode !== 403 && statusCode !== 422) {
    return false;
  }
  const lower = message.toLowerCase();
  return (
    lower.includes('does not require activation') ||
    lower.includes('activation not required') ||
    lower.includes('not activatable') ||
    lower.includes('limit_activations')
  );
}

export class LicenseManager {
  private readonly filePath: string;
  private readonly organizationId: string;
  private readonly signingKey: string;
  private readonly apiBaseUrl: string;
  private readonly offlineGraceMs: number;
  private readonly fetchImpl: typeof fetch;
  private readonly now: () => number;

  private cached: CachedLicensePayload | null = null;
  private onlineVerified = false;
  private lastStatusOverride: 'invalid' | null = null;
  private lastError: string | null = null;

  constructor(options: LicenseManagerOptions = {}) {
    this.filePath = options.filePath ?? getDefaultLicenseFilePath();
    this.organizationId = (options.organizationId ?? process.env.POLAR_ORGANIZATION_ID ?? '').trim();
    const secret = (options.cacheSecret ?? process.env.LICENSE_CACHE_SECRET ?? '').trim();
    const salt = options.machineSalt ?? buildMachineSalt();
    this.signingKey = crypto
      .createHash('sha256')
      .update(`screenmote-license-v1:${salt}:${secret}`)
      .digest('hex');
    this.apiBaseUrl = (options.apiBaseUrl ?? POLAR_API_BASE_URL).replace(/\/+$/, '');
    this.offlineGraceMs = options.offlineGraceMs ?? OFFLINE_GRACE_MS;
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch.bind(globalThis);
    this.now = options.now ?? (() => Date.now());

    this.loadFromDisk();
  }

  private signPayload(payload: CachedLicensePayload): string {
    return crypto
      .createHmac('sha256', this.signingKey)
      .update(canonicalPayloadString(payload))
      .digest('hex');
  }

  private verifySignature(payload: CachedLicensePayload, signature: string): boolean {
    if (typeof signature !== 'string' || !/^[0-9a-f]{64}$/i.test(signature)) {
      return false;
    }
    const expected = this.signPayload(payload);
    const expectedBuf = Buffer.from(expected, 'hex');
    const actualBuf = Buffer.from(signature, 'hex');
    if (expectedBuf.length !== actualBuf.length) {
      return false;
    }
    return crypto.timingSafeEqual(expectedBuf, actualBuf);
  }

  private loadFromDisk(): void {
    this.cached = null;
    this.onlineVerified = false;
    this.lastStatusOverride = null;
    this.lastError = null;

    if (!fs.existsSync(this.filePath)) {
      return;
    }

    try {
      const raw = fs.readFileSync(this.filePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<SignedLicenseCacheFile>;
      if (!parsed || !isValidCachedPayload(parsed.payload) || typeof parsed.signature !== 'string') {
        this.lastError = 'Cached license file is malformed.';
        return;
      }

      if (!this.verifySignature(parsed.payload, parsed.signature)) {
        this.lastError = 'Cached license integrity check failed.';
        return;
      }

      this.cached = parsed.payload;
      this.onlineVerified = false;
    } catch {
      this.cached = null;
      this.lastError = 'Failed to read cached license file.';
    }
  }

  private saveToDisk(payload: CachedLicensePayload): void {
    const dir = path.dirname(this.filePath);
    fs.mkdirSync(dir, { recursive: true });

    const envelope: SignedLicenseCacheFile = {
      payload,
      signature: this.signPayload(payload)
    };

    const json = JSON.stringify(envelope, null, 2);
    const tmpPath = `${this.filePath}.${process.pid}.${this.now()}.${Math.random().toString(36).slice(2, 7)}.tmp`;

    try {
      fs.writeFileSync(tmpPath, json, { encoding: 'utf8', mode: 0o600 });
      fs.renameSync(tmpPath, this.filePath);
    } catch {
      fs.writeFileSync(this.filePath, json, { encoding: 'utf8', mode: 0o600 });
      try {
        if (fs.existsSync(tmpPath)) {
          fs.unlinkSync(tmpPath);
        }
      } catch {
        // ignore cleanup failure
      }
    }
  }

  private removeCacheFile(): void {
    try {
      if (fs.existsSync(this.filePath)) {
        fs.unlinkSync(this.filePath);
      }
    } catch {
      // ignore unlink failure
    }
  }

  private buildFreeState(status: 'free' | 'expired' | 'invalid' = 'free', error: string | null = null): LicenseState {
    const cached = this.cached;
    return {
      plan: 'free',
      status,
      isPro: false,
      maskedKey: cached?.maskedKey ?? null,
      activationId: cached?.activationId ?? null,
      activatedAt: cached?.activatedAt ?? null,
      lastValidatedAt: cached?.lastValidatedAt ?? null,
      expiresAt: cached?.expiresAt ?? null,
      offlineGraceUntil: cached ? cached.lastValidatedAt + this.offlineGraceMs : null,
      entitlements: getEntitlementsForPlan(false),
      error
    };
  }

  /**
   * Returns a safe, client-ready representation of the current license state.
   * Never leaks raw license keys, secrets, or HMAC signatures.
   */
  public getPublicState(): LicenseState {
    const currentNow = this.now();

    if (this.lastStatusOverride === 'invalid') {
      return this.buildFreeState('invalid', this.lastError);
    }

    if (!this.cached) {
      return this.buildFreeState('free', this.lastError);
    }

    const offlineGraceUntil = this.cached.lastValidatedAt + this.offlineGraceMs;

    if (this.cached.expiresAt !== null && currentNow >= this.cached.expiresAt) {
      return this.buildFreeState('expired', 'License has expired.');
    }

    if (currentNow > offlineGraceUntil) {
      return this.buildFreeState(
        'expired',
        'Offline grace period expired. Connect to the internet to revalidate.'
      );
    }

    const status: LicenseStatus = this.onlineVerified ? 'active' : 'grace_offline';
    return {
      plan: this.cached.plan,
      status,
      isPro: true,
      maskedKey: this.cached.maskedKey,
      activationId: this.cached.activationId,
      activatedAt: this.cached.activatedAt,
      lastValidatedAt: this.cached.lastValidatedAt,
      expiresAt: this.cached.expiresAt,
      offlineGraceUntil,
      entitlements: getEntitlementsForPlan(true),
      error: this.lastError
    };
  }

  public hasFeature(feature: ProFeature): boolean {
    const { entitlements } = this.getPublicState();
    switch (feature) {
      case 'multi_brand_tv':
        return entitlements.multiBrandTv;
      case 'unlimited_shows':
        return entitlements.maxTrackedShows === null;
      case 'unlimited_custom_shortcuts':
        return entitlements.maxCustomShortcuts === null;
      case 'macros':
        return entitlements.macros;
      case 'custom_themes':
        return entitlements.customThemes;
      case 'wol':
        return entitlements.wakeOnLan;
      default:
        return false;
    }
  }

  private async postPolar(
    endpoint: 'activate' | 'validate' | 'deactivate',
    body: Record<string, unknown>
  ): Promise<{ ok: boolean; status: number; data: PolarActivationOrValidateResponse | null }> {
    const response = await this.fetchImpl(`${this.apiBaseUrl}/${endpoint}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json'
      },
      body: JSON.stringify(body)
    });

    let data: PolarActivationOrValidateResponse | null = null;
    try {
      data = (await response.json()) as PolarActivationOrValidateResponse;
    } catch {
      data = null;
    }

    return { ok: response.ok, status: response.status, data };
  }

  /**
   * Activates a Polar.sh license key and stores a signed local cache for offline grace.
   */
  public async activateKey(rawKey: string, label?: string): Promise<LicenseOperationResult> {
    const trimmedKey = rawKey.trim();
    if (trimmedKey.length < 6 || trimmedKey.length > 256 || /\s/.test(trimmedKey)) {
      const error = 'Invalid license key format.';
      this.lastError = error;
      return { ok: false, state: this.getPublicState(), error };
    }

    const deviceLabel = (label?.trim() || os.hostname() || 'ScreenMote').slice(0, 120);
    const baseBody: Record<string, unknown> = {
      key: trimmedKey,
      ...(this.organizationId ? { organization_id: this.organizationId } : {})
    };

    try {
      let result = await this.postPolar('activate', {
        ...baseBody,
        label: deviceLabel
      });

      if (!result.ok) {
        const message = extractPolarErrorMessage(result.data, `Activation failed (HTTP ${result.status}).`);
        if (isActivationNotRequiredError(result.status, message)) {
          result = await this.postPolar('validate', baseBody);
        } else {
          this.lastError = message;
          return { ok: false, state: this.getPublicState(), error: message };
        }
      }

      if (!result.ok || !result.data) {
        const error = extractPolarErrorMessage(
          result.data,
          `License validation failed (HTTP ${result.status}).`
        );
        this.lastError = error;
        return { ok: false, state: this.getPublicState(), error };
      }

      const data = result.data;
      const keyObj = data.license_key ?? data;
      if (!isPolarGrantedStatus(keyObj.status)) {
        const error = `License key is not active (${keyObj.status ?? 'invalid'}).`;
        this.lastError = error;
        return { ok: false, state: this.getPublicState(), error };
      }

      const currentNow = this.now();
      const expiresAt = parseTimestamp(keyObj.expires_at);
      if (expiresAt !== null && currentNow >= expiresAt) {
        const error = 'License key has expired.';
        this.lastError = error;
        return { ok: false, state: this.getPublicState(), error };
      }

      const activationId =
        (data.license_key && typeof data.id === 'string' ? data.id : null) ??
        (typeof data.activation?.id === 'string' ? data.activation.id : null);

      const payload: CachedLicensePayload = {
        version: 1,
        plan: inferProPlan(data, expiresAt),
        key: trimmedKey,
        maskedKey: maskLicenseKey(trimmedKey),
        activationId,
        activatedAt: currentNow,
        lastValidatedAt: currentNow,
        expiresAt
      };

      this.saveToDisk(payload);
      this.cached = payload;
      this.onlineVerified = true;
      this.lastStatusOverride = null;
      this.lastError = null;

      return { ok: true, state: this.getPublicState() };
    } catch {
      const error = 'Unable to reach Polar.sh licensing service. Check your internet connection.';
      this.lastError = error;
      return { ok: false, state: this.getPublicState(), error };
    }
  }

  /**
   * Revalidates the currently cached license key against Polar.sh.
   * On transient network or 5xx errors, preserves the 14-day offline grace period.
   */
  public async revalidate(): Promise<LicenseOperationResult> {
    if (!this.cached) {
      return { ok: true, state: this.getPublicState() };
    }

    const body: Record<string, unknown> = {
      key: this.cached.key,
      ...(this.organizationId ? { organization_id: this.organizationId } : {}),
      ...(this.cached.activationId ? { activation_id: this.cached.activationId } : {})
    };

    try {
      const result = await this.postPolar('validate', body);

      if (result.status >= 500) {
        const error = `Licensing server temporarily unavailable (HTTP ${result.status}).`;
        this.onlineVerified = false;
        this.lastError = error;
        return { ok: false, state: this.getPublicState(), error };
      }

      if (!result.ok || !result.data) {
        const error = extractPolarErrorMessage(
          result.data,
          `License is no longer valid (HTTP ${result.status}).`
        );
        this.onlineVerified = false;
        this.lastStatusOverride = 'invalid';
        this.lastError = error;
        this.removeCacheFile();
        return { ok: false, state: this.getPublicState(), error };
      }

      const data = result.data;
      const keyObj = data.license_key ?? data;
      if (!isPolarGrantedStatus(keyObj.status)) {
        const error = `License status is ${keyObj.status ?? 'invalid'}.`;
        this.onlineVerified = false;
        this.lastStatusOverride = 'invalid';
        this.lastError = error;
        this.removeCacheFile();
        return { ok: false, state: this.getPublicState(), error };
      }

      const currentNow = this.now();
      const expiresAt = parseTimestamp(keyObj.expires_at);
      const updated: CachedLicensePayload = {
        ...this.cached,
        plan: inferProPlan(data, expiresAt),
        lastValidatedAt: currentNow,
        expiresAt
      };

      this.saveToDisk(updated);
      this.cached = updated;
      this.onlineVerified = expiresAt === null || currentNow < expiresAt;
      this.lastStatusOverride = null;
      this.lastError = null;

      const state = this.getPublicState();
      return {
        ok: state.isPro,
        state,
        ...(state.isPro ? {} : { error: state.error ?? 'License has expired.' })
      };
    } catch {
      const error = 'Offline — using cached license grace period.';
      this.onlineVerified = false;
      this.lastError = error;
      return { ok: false, state: this.getPublicState(), error };
    }
  }

  /**
   * Deactivates the current license locally and best-effort notifies Polar.sh.
   */
  public async deactivate(): Promise<LicenseOperationResult> {
    const previous = this.cached;

    if (previous && previous.activationId) {
      try {
        await this.postPolar('deactivate', {
          key: previous.key,
          activation_id: previous.activationId,
          ...(this.organizationId ? { organization_id: this.organizationId } : {})
        });
      } catch {
        // Best-effort remote deactivation; always clear local state.
      }
    }

    this.cached = null;
    this.onlineVerified = false;
    this.lastStatusOverride = null;
    this.lastError = null;
    this.removeCacheFile();

    return { ok: true, state: this.getPublicState() };
  }
}
