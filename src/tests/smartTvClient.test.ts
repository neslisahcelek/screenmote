import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  SMART_TV_BRAND_OPTIONS,
  connectSmartTv,
  discoverSmartTvDevices,
  fetchSmartTvStatus,
  formatTvStatusLabel,
  getBrandMeta,
  getSmartTvCopy,
  isValidLanTvHost,
  mapNavigationToSmartTvKey,
  mapVestelKeyToSmartTvKey,
  sendSmartTvKey,
  setSmartTvVolume,
  supportsAbsoluteVolume
} from '../client/remote/smartTvClient.js';

describe('smartTvClient helpers', () => {
  it('validates RFC1918 IPv4 and .local mDNS hosts while rejecting unsafe hosts', () => {
    expect(isValidLanTvHost('192.168.1.50')).toBe(true);
    expect(isValidLanTvHost('10.0.0.12')).toBe(true);
    expect(isValidLanTvHost('172.16.0.1')).toBe(true);
    expect(isValidLanTvHost('172.31.255.254')).toBe(true);
    expect(isValidLanTvHost('living-room-tv.local')).toBe(true);
    expect(isValidLanTvHost('  192.168.0.100  ')).toBe(true);

    expect(isValidLanTvHost('')).toBe(false);
    expect(isValidLanTvHost(null)).toBe(false);
    expect(isValidLanTvHost('8.8.8.8')).toBe(false);
    expect(isValidLanTvHost('172.32.0.1')).toBe(false);
    expect(isValidLanTvHost('169.254.169.254')).toBe(false);
    expect(isValidLanTvHost('127.0.0.1')).toBe(false);
    expect(isValidLanTvHost('localhost')).toBe(false);
    expect(isValidLanTvHost('http://192.168.1.50')).toBe(false);
    expect(isValidLanTvHost('192.168.1.999')).toBe(false);
    expect(isValidLanTvHost('evil.example.com')).toBe(false);
  });

  it('exposes all 4 supported brands with accurate absolute volume capabilities', () => {
    expect(SMART_TV_BRAND_OPTIONS.map((b) => b.brand)).toEqual([
      'lg_webos',
      'samsung_tizen',
      'android_tv',
      'vestel'
    ]);
    expect(supportsAbsoluteVolume('lg_webos')).toBe(true);
    expect(supportsAbsoluteVolume('vestel')).toBe(true);
    expect(supportsAbsoluteVolume('samsung_tizen')).toBe(false);
    expect(supportsAbsoluteVolume('android_tv')).toBe(false);
    expect(getBrandMeta('lg_webos').shortLabel).toBe('LG');
  });

  it('maps navigation directions and Vestel keys to SmartTvKey values', () => {
    expect(mapNavigationToSmartTvKey('UP')).toBe('UP');
    expect(mapNavigationToSmartTvKey('DOWN')).toBe('DOWN');
    expect(mapNavigationToSmartTvKey('LEFT')).toBe('LEFT');
    expect(mapNavigationToSmartTvKey('RIGHT')).toBe('RIGHT');
    expect(mapNavigationToSmartTvKey('SELECT')).toBe('OK');

    expect(mapVestelKeyToSmartTvKey('VOL_UP')).toBe('VOL_UP');
    expect(mapVestelKeyToSmartTvKey('EXIT')).toBe('BACK');
    expect(mapVestelKeyToSmartTvKey('INFO')).toBeNull();
  });

  it('provides complete localized EN and TR copy bundles and status labels', () => {
    const en = getSmartTvCopy('en');
    const tr = getSmartTvCopy('tr');
    expect(Object.keys(tr).sort()).toEqual(Object.keys(en).sort());
    for (const key of Object.keys(en) as Array<keyof typeof en>) {
      expect(en[key].trim().length).toBeGreaterThan(0);
      expect(tr[key].trim().length).toBeGreaterThan(0);
    }

    expect(
      formatTvStatusLabel(
        { brand: 'lg_webos', host: null, connected: false, discovering: true },
        'en'
      )
    ).toBe('Scanning Wi-Fi…');
    expect(
      formatTvStatusLabel(
        { brand: 'samsung_tizen', host: '192.168.1.44', connected: true, discovering: false },
        'tr'
      )
    ).toBe('Samsung 192.168.1.44');
    expect(
      formatTvStatusLabel(
        { brand: 'android_tv', host: null, connected: false, discovering: false },
        'tr'
      )
    ).toBe('Android · TV bağlı değil');
  });

  it('calls the expected /api/smart-tv endpoints and clamps volume safely', async () => {
    const calls: Array<{ url: string; method: string; body?: string }> = [];
    const mockFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push({
        url: String(input),
        method: init?.method ?? 'GET',
        body: typeof init?.body === 'string' ? init.body : undefined
      });
      return new Response(
        JSON.stringify({ ok: true, devices: [], status: { activeBrand: 'lg_webos' } }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as unknown as typeof fetch;

    expect((await fetchSmartTvStatus(mockFetch)).ok).toBe(true);
    expect((await discoverSmartTvDevices(mockFetch)).ok).toBe(true);
    expect((await connectSmartTv('lg_webos', ' 192.168.1.60 ', mockFetch)).ok).toBe(true);
    expect((await sendSmartTvKey('HOME', mockFetch)).ok).toBe(true);
    expect((await setSmartTvVolume(140, mockFetch)).ok).toBe(true);
    expect((await setSmartTvVolume(-5, mockFetch)).ok).toBe(true);

    expect(calls).toEqual([
      { url: '/api/smart-tv', method: 'GET', body: undefined },
      { url: '/api/smart-tv/discover', method: 'POST', body: undefined },
      {
        url: '/api/smart-tv/connect',
        method: 'POST',
        body: JSON.stringify({ brand: 'lg_webos', host: '192.168.1.60' })
      },
      {
        url: '/api/smart-tv/key',
        method: 'POST',
        body: JSON.stringify({ key: 'HOME' })
      },
      {
        url: '/api/smart-tv/volume',
        method: 'POST',
        body: JSON.stringify({ volume: 100 })
      },
      {
        url: '/api/smart-tv/volume',
        method: 'POST',
        body: JSON.stringify({ volume: 0 })
      }
    ]);
  });

  it('handles HTTP errors and network failures gracefully without throwing', async () => {
    const failHttp = vi.fn(async () =>
      new Response(JSON.stringify({ ok: false, error: 'Unsupported brand' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      })
    ) as unknown as typeof fetch;

    const httpRes = await connectSmartTv('samsung_tizen', '8.8.8.8', failHttp);
    expect(httpRes.ok).toBe(false);
    expect(httpRes.error).toBe('Unsupported brand');

    const failNet = vi.fn(async () => {
      throw new Error('offline');
    }) as unknown as typeof fetch;

    const netRes = await sendSmartTvKey('OK', failNet);
    expect(netRes.ok).toBe(false);
    expect(netRes.error).toBeTruthy();
  });
});

describe('website Free Beta mode integrity', () => {
  it('links primary CTAs to GitHub Releases with zero dead /pro links and matching EN/TR keys', () => {
    const htmlPath = path.resolve(process.cwd(), 'website', 'index.html');
    const html = fs.readFileSync(htmlPath, 'utf8');

    expect(html).toContain('https://github.com/neslisahcelek/screenmote/releases/latest');
    expect(html).toContain('https://github.com/neslisahcelek/screenmote/releases');
    expect(html).toContain('Free during Beta');
    expect(html).toContain('Beta Boyunca Ücretsiz');
    expect(html).not.toMatch(/href=["'][^"']*\/pro["']/i);
    expect(html).not.toMatch(/href=["']#stores["']/i);

    const normalizedHtml = html.replace(/\r\n/g, '\n');
    const usedKeys = new Set(
      [...normalizedHtml.matchAll(/data-i18n="([^"]+)"/g)].map((m) => m[1])
    );
    expect(usedKeys.size).toBeGreaterThan(40);

    const dictMatch = normalizedHtml.match(/var DICT = (\{[\s\S]*?\n        \});/);
    expect(dictMatch).toBeTruthy();
    const parts = dictMatch![1].split(/\n          tr:\s*\{/);
    expect(parts).toHaveLength(2);
    const enBlock = parts[0];
    const trBlock = parts[1];

    for (const key of usedKeys) {
      expect(enBlock, `Missing EN key: ${key}`).toMatch(new RegExp(`\\b${key}:`));
      expect(trBlock, `Missing TR key: ${key}`).toMatch(new RegExp(`\\b${key}:`));
    }
  });
});
