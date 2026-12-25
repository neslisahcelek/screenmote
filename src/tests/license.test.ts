import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  FREE_MAX_CUSTOM_SHORTCUTS,
  FREE_MAX_TRACKED_SHOWS,
  LicenseManager,
  OFFLINE_GRACE_MS,
  maskLicenseKey,
  type ProFeature
} from '../server/license.js';

const ALL_PRO_FEATURES: ProFeature[] = [
  'multi_brand_tv',
  'unlimited_shows',
  'unlimited_custom_shortcuts',
  'macros',
  'custom_themes',
  'wol'
];

function createJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' }
  });
}

describe('LicenseManager (Polar.sh Licensing & Offline Grace)', () => {
  let tempFilePath: string;

  beforeEach(() => {
    tempFilePath = path.join(
      os.tmpdir(),
      `screenmote-license-test-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.json`
    );
  });

  afterEach(() => {
    try {
      if (fs.existsSync(tempFilePath)) {
        fs.unlinkSync(tempFilePath);
      }
    } catch {
      // ignore cleanup error
    }
  });

  it('defaults to free tier with exact free entitlement limits when no cache exists', () => {
    const manager = new LicenseManager({
      filePath: tempFilePath,
      organizationId: 'org_test_123',
      cacheSecret: 'test-secret-xyz'
    });

    const state = manager.getPublicState();
    expect(state.plan).toBe('free');
    expect(state.status).toBe('free');
    expect(state.isPro).toBe(false);
    expect(state.maskedKey).toBeNull();
    expect(state.entitlements).toEqual({
      isPro: false,
      maxTrackedShows: FREE_MAX_TRACKED_SHOWS,
      maxCustomShortcuts: FREE_MAX_CUSTOM_SHORTCUTS,
      multiBrandTv: false,
      macros: false,
      customThemes: false,
      wakeOnLan: false
    });
    expect(state.entitlements.maxTrackedShows).toBe(2);
    expect(state.entitlements.maxCustomShortcuts).toBe(6);

    for (const feature of ALL_PRO_FEATURES) {
      expect(manager.hasFeature(feature)).toBe(false);
    }
  });

  it('activates a Polar.sh lifetime key, unlocks all Pro features, and never leaks the raw key', async () => {
    const nowMs = Date.UTC(2026, 4, 1, 12, 0, 0);
    const rawKey = 'SM-9876-5432-ABCD';
    const secret = 'super-secret-hmac-pepper';
    const orgId = 'org_polar_screenmote';

    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      createJsonResponse({
        id: 'act_001',
        license_key: {
          id: 'lk_001',
          status: 'granted',
          expires_at: null
        }
      })
    );

    const manager = new LicenseManager({
      filePath: tempFilePath,
      organizationId: orgId,
      cacheSecret: secret,
      fetchImpl: fetchMock,
      now: () => nowMs
    });

    const result = await manager.activateKey(rawKey, 'Living Room PC');
    expect(result.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toContain('/activate');
    expect(init?.method).toBe('POST');
    expect(JSON.parse(String(init?.body))).toEqual({
      key: rawKey,
      organization_id: orgId,
      label: 'Living Room PC'
    });

    const state = manager.getPublicState();
    expect(state.plan).toBe('pro_lifetime');
    expect(state.status).toBe('active');
    expect(state.isPro).toBe(true);
    expect(state.maskedKey).toBe('SM-••••-ABCD');
    expect(state.activationId).toBe('act_001');
    expect(state.offlineGraceUntil).toBe(nowMs + OFFLINE_GRACE_MS);
    expect(state.entitlements).toEqual({
      isPro: true,
      maxTrackedShows: null,
      maxCustomShortcuts: null,
      multiBrandTv: true,
      macros: true,
      customThemes: true,
      wakeOnLan: true
    });

    for (const feature of ALL_PRO_FEATURES) {
      expect(manager.hasFeature(feature)).toBe(true);
    }

    // Zero Leakage: raw key, cache secret, and organization ID must never appear in public state
    const serialized = JSON.stringify(state);
    expect(serialized).not.toContain(rawKey);
    expect(serialized).not.toContain('9876');
    expect(serialized).not.toContain('5432');
    expect(serialized).not.toContain(secret);
    expect(serialized).not.toContain(orgId);
  });

  it('activates a Polar.sh yearly key when expires_at is present', async () => {
    const nowMs = Date.UTC(2026, 4, 1, 12, 0, 0);
    const expiresIso = new Date(nowMs + 365 * 24 * 60 * 60 * 1000).toISOString();

    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      createJsonResponse({
        id: 'act_yearly_1',
        license_key: {
          id: 'lk_yearly_1',
          status: 'granted',
          expires_at: expiresIso
        }
      })
    );

    const manager = new LicenseManager({
      filePath: tempFilePath,
      organizationId: 'org_test',
      fetchImpl: fetchMock,
      now: () => nowMs
    });

    const result = await manager.activateKey('SM-YEAR-2026-9999');
    expect(result.ok).toBe(true);
    expect(result.state.plan).toBe('pro_yearly');
    expect(result.state.status).toBe('active');
    expect(result.state.expiresAt).toBe(Date.parse(expiresIso));
  });

  it('rejects malformed or Polar-invalid license keys without unlocking Pro', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(createJsonResponse({ detail: 'License key not found.' }, 404));

    const manager = new LicenseManager({
      filePath: tempFilePath,
      organizationId: 'org_test',
      fetchImpl: fetchMock
    });

    const badFormat = await manager.activateKey('abc');
    expect(badFormat.ok).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();

    const rejected = await manager.activateKey('SM-FAKE-0000-DEAD');
    expect(rejected.ok).toBe(false);
    expect(rejected.error).toContain('License key not found');
    expect(rejected.state.isPro).toBe(false);
    expect(rejected.state.plan).toBe('free');
    expect(manager.hasFeature('multi_brand_tv')).toBe(false);
    expect(fs.existsSync(tempFilePath)).toBe(false);
  });

  it('persists HMAC-signed cache and preserves Pro during the 14-day offline grace period', async () => {
    let clock = Date.UTC(2026, 5, 1, 0, 0, 0);
    const rawKey = 'SM-GRACE-1111-7777';

    const activateFetch = vi.fn<typeof fetch>().mockResolvedValueOnce(
      createJsonResponse({
        id: 'act_grace_1',
        license_key: { status: 'granted', expires_at: null }
      })
    );

    const first = new LicenseManager({
      filePath: tempFilePath,
      organizationId: 'org_test',
      cacheSecret: 'shared-secret',
      machineSalt: 'stable-machine-id',
      fetchImpl: activateFetch,
      now: () => clock
    });

    expect((await first.activateKey(rawKey)).ok).toBe(true);
    expect(fs.existsSync(tempFilePath)).toBe(true);

    // Advance 7 days and simulate offline restart
    clock += 7 * 24 * 60 * 60 * 1000;
    const offlineFetch = vi.fn<typeof fetch>().mockRejectedValue(new TypeError('fetch failed'));

    const reloaded = new LicenseManager({
      filePath: tempFilePath,
      organizationId: 'org_test',
      cacheSecret: 'shared-secret',
      machineSalt: 'stable-machine-id',
      fetchImpl: offlineFetch,
      now: () => clock
    });

    const stateBeforeReval = reloaded.getPublicState();
    expect(stateBeforeReval.status).toBe('grace_offline');
    expect(stateBeforeReval.isPro).toBe(true);
    expect(stateBeforeReval.plan).toBe('pro_lifetime');
    expect(stateBeforeReval.maskedKey).toBe('SM-••••-7777');
    expect(reloaded.hasFeature('macros')).toBe(true);
    expect(reloaded.hasFeature('wol')).toBe(true);

    // Revalidating while offline keeps grace_offline intact
    const revalResult = await reloaded.revalidate();
    expect(revalResult.ok).toBe(false);
    expect(revalResult.state.status).toBe('grace_offline');
    expect(revalResult.state.isPro).toBe(true);
  });

  it('falls back to free tier once the 14-day offline grace period expires and restores when back online', async () => {
    let clock = Date.UTC(2026, 6, 1, 0, 0, 0);
    const rawKey = 'SM-EXPIRE-2222-8888';

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        createJsonResponse({
          id: 'act_exp_1',
          license_key: { status: 'granted', expires_at: null }
        })
      )
      .mockResolvedValueOnce(
        createJsonResponse({
          id: 'lk_exp_1',
          status: 'granted',
          expires_at: null
        })
      );

    const manager = new LicenseManager({
      filePath: tempFilePath,
      organizationId: 'org_test',
      cacheSecret: 'grace-secret',
      machineSalt: 'stable-machine-id',
      fetchImpl: fetchMock,
      now: () => clock
    });

    expect((await manager.activateKey(rawKey)).ok).toBe(true);

    // Move past 14-day offline grace window by 1 second
    clock += OFFLINE_GRACE_MS + 1000;

    const expiredState = manager.getPublicState();
    expect(expiredState.status).toBe('expired');
    expect(expiredState.plan).toBe('free');
    expect(expiredState.isPro).toBe(false);
    expect(expiredState.entitlements.maxTrackedShows).toBe(2);
    expect(expiredState.entitlements.maxCustomShortcuts).toBe(6);
    for (const feature of ALL_PRO_FEATURES) {
      expect(manager.hasFeature(feature)).toBe(false);
    }

    // Coming back online and revalidating restores Pro immediately
    const restored = await manager.revalidate();
    expect(restored.ok).toBe(true);
    expect(restored.state.status).toBe('active');
    expect(restored.state.isPro).toBe(true);
    expect(restored.state.plan).toBe('pro_lifetime');
    expect(manager.hasFeature('custom_themes')).toBe(true);
  });

  it('rejects a tampered cache file whose HMAC-SHA256 signature does not match', async () => {
    const nowMs = Date.UTC(2026, 7, 1, 0, 0, 0);
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      createJsonResponse({
        id: 'act_tamper_1',
        license_key: { status: 'granted', expires_at: null }
      })
    );

    const manager = new LicenseManager({
      filePath: tempFilePath,
      organizationId: 'org_test',
      cacheSecret: 'hmac-key',
      machineSalt: 'machine-a',
      fetchImpl: fetchMock,
      now: () => nowMs
    });

    expect((await manager.activateKey('SM-TAMPER-3333-4444')).ok).toBe(true);

    // Tamper with lastValidatedAt on disk without recomputing HMAC
    const parsed = JSON.parse(fs.readFileSync(tempFilePath, 'utf8'));
    parsed.payload.lastValidatedAt = nowMs + 365 * 24 * 60 * 60 * 1000;
    fs.writeFileSync(tempFilePath, JSON.stringify(parsed, null, 2), 'utf8');

    const reloaded = new LicenseManager({
      filePath: tempFilePath,
      organizationId: 'org_test',
      cacheSecret: 'hmac-key',
      machineSalt: 'machine-a',
      now: () => nowMs
    });

    expect(reloaded.getPublicState().isPro).toBe(false);
    expect(reloaded.getPublicState().plan).toBe('free');
    expect(reloaded.hasFeature('unlimited_shows')).toBe(false);
  });

  it('deactivates license, notifies Polar.sh, removes cache file, and resets to free', async () => {
    const nowMs = Date.UTC(2026, 8, 1, 0, 0, 0);
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        createJsonResponse({
          id: 'act_deact_1',
          license_key: { status: 'granted', expires_at: null }
        })
      )
      .mockResolvedValueOnce(new Response(null, { status: 204 }));

    const manager = new LicenseManager({
      filePath: tempFilePath,
      organizationId: 'org_test',
      fetchImpl: fetchMock,
      now: () => nowMs
    });

    expect((await manager.activateKey('SM-DEACT-5555-6666')).ok).toBe(true);
    expect(fs.existsSync(tempFilePath)).toBe(true);

    const deactivated = await manager.deactivate();
    expect(deactivated.ok).toBe(true);
    expect(deactivated.state.plan).toBe('free');
    expect(deactivated.state.status).toBe('free');
    expect(deactivated.state.isPro).toBe(false);
    expect(deactivated.state.maskedKey).toBeNull();
    expect(fs.existsSync(tempFilePath)).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[1][0])).toContain('/deactivate');

    // Reloading confirms free state persists
    const reloaded = new LicenseManager({
      filePath: tempFilePath,
      organizationId: 'org_test'
    });
    expect(reloaded.getPublicState().isPro).toBe(false);
    expect(reloaded.getPublicState().plan).toBe('free');
  });

  it('masks license keys safely across hyphenated and plain formats', () => {
    expect(maskLicenseKey('SM-1234-5678-ABCD')).toBe('SM-••••-ABCD');
    expect(maskLicenseKey('ABCDEF1234567890')).toBe('••••-7890');
    expect(maskLicenseKey('short')).toBe('••••');
  });
});
