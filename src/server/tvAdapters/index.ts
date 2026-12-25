import fs from 'node:fs';
import path from 'node:path';
import type { VestelKeyName } from '../../shared/types.js';
import {
  VESTEL_DIAL_PORT,
  VestelTvController,
  isSafeLocalTvHost
} from '../vestelTv.js';
import { AndroidTvAdapter } from './androidTvAdapter.js';
import { LgWebOsAdapter } from './lgWebOsAdapter.js';
import { SamsungTizenAdapter } from './samsungTizenAdapter.js';
import {
  SMART_TV_BRANDS,
  isSmartTvBrand,
  type DiscoveredTvDevice,
  type SmartTvAdapter,
  type SmartTvAdapterStatus,
  type SmartTvBrand,
  type SmartTvKey
} from './types.js';

export * from './types.js';
export * from './lgWebOsAdapter.js';
export * from './samsungTizenAdapter.js';
export * from './androidTvAdapter.js';

export const VESTEL_SMART_KEY_MAP: Record<SmartTvKey, VestelKeyName> = {
  POWER: 'POWER',
  VOL_UP: 'VOL_UP',
  VOL_DOWN: 'VOL_DOWN',
  MUTE: 'MUTE',
  UP: 'UP',
  DOWN: 'DOWN',
  LEFT: 'LEFT',
  RIGHT: 'RIGHT',
  OK: 'OK',
  BACK: 'BACK',
  HOME: 'MENU',
  MENU: 'MENU',
  SOURCE: 'SOURCE',
  CH_UP: 'CH_UP',
  CH_DOWN: 'CH_DOWN',
  PLAY_PAUSE: 'OK'
};

export class VestelTvAdapter implements SmartTvAdapter {
  public readonly brand = 'vestel' as const;
  public readonly displayName = 'Vestel Smart TV';

  private readonly controller: VestelTvController;
  private readonly ownsController: boolean;

  constructor(controller?: VestelTvController) {
    this.controller = controller ?? new VestelTvController();
    this.ownsController = !controller;
  }

  public getController(): VestelTvController {
    return this.controller;
  }

  public async discover(): Promise<DiscoveredTvDevice[]> {
    const host = await this.controller.discover();
    if (!host || !isSafeLocalTvHost(host)) return [];
    return [
      {
        brand: this.brand,
        host,
        name: `Vestel Smart TV (${host})`,
        port: VESTEL_DIAL_PORT,
        requiresPairing: false
      }
    ];
  }

  public async connect(host: string): Promise<boolean> {
    if (!isSafeLocalTvHost(host)) {
      this.controller.setConfig({ host });
      return false;
    }
    const result = this.controller.setConfig({ host: host.trim() });
    return result.ok;
  }

  public async sendKey(key: SmartTvKey): Promise<boolean> {
    const mapped = VESTEL_SMART_KEY_MAP[key];
    if (!mapped) return false;
    return this.controller.sendKey(mapped);
  }

  public async setVolume(vol: number): Promise<boolean> {
    return this.controller.setVolume(vol);
  }

  public async setMute(muted: boolean): Promise<boolean> {
    const status = this.controller.getStatus();
    if (Boolean(status.muted) === Boolean(muted) && status.connected) {
      return true;
    }
    return this.controller.sendKey('MUTE');
  }

  public getStatus(): SmartTvAdapterStatus {
    const s = this.controller.getStatus();
    return {
      brand: this.brand,
      displayName: this.displayName,
      host: s.activeHost,
      connected: s.connected,
      paired: Boolean(s.activeHost),
      discovering: s.discovering,
      lastError: s.lastError,
      volume: s.volume,
      muted: s.muted,
      deviceName: s.activeHost ? `Vestel Smart TV (${s.activeHost})` : null
    };
  }

  public dispose(): void {
    if (this.ownsController) {
      this.controller.close();
    }
  }
}

export interface PersistedSmartTvDevice {
  host: string;
  name?: string;
  clientKey?: string;
  token?: string;
}

export interface PersistedSmartTvConfig {
  activeBrand: SmartTvBrand | null;
  devices: Partial<Record<SmartTvBrand, PersistedSmartTvDevice>>;
}

export interface SmartTvManagerStatus {
  activeBrand: SmartTvBrand | null;
  activeHost: string | null;
  connected: boolean;
  discoveredDevices: DiscoveredTvDevice[];
  adapters: Record<SmartTvBrand, SmartTvAdapterStatus>;
}

export interface SmartTvManagerOptions {
  configFilePath?: string | null;
  vestelController?: VestelTvController;
  adapters?: Partial<Record<SmartTvBrand, SmartTvAdapter>>;
  onStateChange?: (status: SmartTvManagerStatus) => void;
}

export function getDefaultSmartTvConfigFilePath(): string {
  return path.resolve(process.cwd(), 'data', 'smart-tvs.json');
}

export class SmartTvManager {
  private readonly configFilePath: string | null;
  private readonly adapters: Record<SmartTvBrand, SmartTvAdapter>;
  private readonly onStateChange?: (status: SmartTvManagerStatus) => void;

  private activeBrand: SmartTvBrand | null = null;
  private savedDevices: Partial<Record<SmartTvBrand, PersistedSmartTvDevice>> = {};
  private discoveredDevices: DiscoveredTvDevice[] = [];

  constructor(options: SmartTvManagerOptions = {}) {
    this.configFilePath =
      options.configFilePath !== undefined
        ? options.configFilePath
        : process.env.VITEST === 'true'
          ? null
          : getDefaultSmartTvConfigFilePath();
    this.onStateChange = options.onStateChange;

    this.loadPersistedConfig();

    const savedLgKey = this.savedDevices.lg_webos?.clientKey ?? null;
    const savedSamsungToken = this.savedDevices.samsung_tizen?.token ?? null;

    const vestelAdapter =
      options.adapters?.vestel ?? new VestelTvAdapter(options.vestelController);
    const lgAdapter =
      options.adapters?.lg_webos ??
      new LgWebOsAdapter({
        clientKey: savedLgKey,
        onClientKey: (host, clientKey) => {
          this.updateSavedDevice('lg_webos', { host, clientKey });
        }
      });
    const samsungAdapter =
      options.adapters?.samsung_tizen ??
      new SamsungTizenAdapter({
        token: savedSamsungToken,
        onToken: (host, token) => {
          this.updateSavedDevice('samsung_tizen', { host, token });
        }
      });
    const androidAdapter = options.adapters?.android_tv ?? new AndroidTvAdapter();

    this.adapters = {
      vestel: vestelAdapter,
      lg_webos: lgAdapter,
      samsung_tizen: samsungAdapter,
      android_tv: androidAdapter
    };

    // If Vestel already has a configured host and no activeBrand was persisted yet, default to Vestel
    if (!this.activeBrand && vestelAdapter.getStatus().host) {
      this.activeBrand = 'vestel';
    }
  }

  private updateSavedDevice(
    brand: SmartTvBrand,
    update: Partial<PersistedSmartTvDevice> & { host: string }
  ): void {
    if (!isSafeLocalTvHost(update.host)) return;
    const prev = this.savedDevices[brand];
    this.savedDevices[brand] = {
      ...prev,
      ...update,
      host: update.host.trim()
    };
    this.savePersistedConfig();
  }

  private loadPersistedConfig(): void {
    if (!this.configFilePath) return;
    try {
      if (!fs.existsSync(this.configFilePath)) return;
      const raw = fs.readFileSync(this.configFilePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedSmartTvConfig>;
      if (!parsed || typeof parsed !== 'object') return;

      if (parsed.activeBrand === null) {
        this.activeBrand = null;
      } else if (isSmartTvBrand(parsed.activeBrand)) {
        this.activeBrand = parsed.activeBrand;
      }

      if (parsed.devices && typeof parsed.devices === 'object') {
        for (const brand of SMART_TV_BRANDS) {
          const entry = parsed.devices[brand];
          if (!entry || typeof entry !== 'object') continue;
          if (!isSafeLocalTvHost(entry.host)) continue;

          const clean: PersistedSmartTvDevice = {
            host: entry.host.trim()
          };
          if (typeof entry.name === 'string' && entry.name.trim()) {
            clean.name = entry.name.trim().slice(0, 80);
          }
          if (typeof entry.clientKey === 'string' && entry.clientKey.trim()) {
            clean.clientKey = entry.clientKey.trim().slice(0, 256);
          }
          if (typeof entry.token === 'string' && entry.token.trim()) {
            clean.token = entry.token.trim().slice(0, 256);
          }
          this.savedDevices[brand] = clean;
        }
      }
    } catch {
      // Ignore corrupt config file
    }
  }

  private savePersistedConfig(): void {
    if (!this.configFilePath) return;
    try {
      const dir = path.dirname(this.configFilePath);
      fs.mkdirSync(dir, { recursive: true });
      const payload: PersistedSmartTvConfig = {
        activeBrand: this.activeBrand,
        devices: this.savedDevices
      };
      fs.writeFileSync(this.configFilePath, JSON.stringify(payload, null, 2), 'utf8');
    } catch {
      // Ignore filesystem write failures
    }
  }

  private emitChange(): void {
    this.onStateChange?.(this.getStatus());
  }

  public getAdapter(brand: SmartTvBrand): SmartTvAdapter {
    return this.adapters[brand];
  }

  public getActiveBrand(): SmartTvBrand | null {
    return this.activeBrand;
  }

  public getActiveAdapter(): SmartTvAdapter | null {
    return this.activeBrand ? this.adapters[this.activeBrand] : null;
  }

  public getSavedDevice(brand: SmartTvBrand): PersistedSmartTvDevice | null {
    const entry = this.savedDevices[brand];
    return entry ? { ...entry } : null;
  }

  public async setActiveTv(
    brand: SmartTvBrand,
    host: string
  ): Promise<{ ok: boolean; error?: string }> {
    if (!isSmartTvBrand(brand)) {
      return { ok: false, error: `Unsupported Smart TV brand: ${String(brand)}` };
    }
    if (!isSafeLocalTvHost(host)) {
      return {
        ok: false,
        error:
          'Invalid TV host. Only private RFC1918 LAN IPv4 addresses and .local hostnames are allowed.'
      };
    }

    const cleanHost = host.trim();
    const adapter = this.adapters[brand];
    const ok = await adapter.connect(cleanHost);
    if (!ok) {
      const status = adapter.getStatus();
      this.emitChange();
      return {
        ok: false,
        error: status.lastError ?? `Failed to connect to ${adapter.displayName} at ${cleanHost}`
      };
    }

    this.activeBrand = brand;
    this.updateSavedDevice(brand, {
      host: cleanHost,
      name: adapter.getStatus().deviceName ?? undefined
    });
    this.emitChange();
    return { ok: true };
  }

  public async discoverBrand(brand: SmartTvBrand): Promise<DiscoveredTvDevice[]> {
    const adapter = this.adapters[brand];
    const found = await adapter.discover();
    return found.filter((d) => isSafeLocalTvHost(d.host));
  }

  public async discoverAll(): Promise<DiscoveredTvDevice[]> {
    const settled = await Promise.allSettled(
      SMART_TV_BRANDS.map((brand) => this.adapters[brand].discover())
    );

    const seen = new Set<string>();
    const combined: DiscoveredTvDevice[] = [];

    for (const res of settled) {
      if (res.status !== 'fulfilled') continue;
      for (const device of res.value) {
        if (!isSafeLocalTvHost(device.host)) continue;
        const key = `${device.brand}:${device.host.trim().toLowerCase()}`;
        if (seen.has(key)) continue;
        seen.add(key);
        combined.push({
          ...device,
          host: device.host.trim()
        });
      }
    }

    this.discoveredDevices = combined;
    this.emitChange();
    return combined.map((d) => ({ ...d }));
  }

  public async sendKey(key: SmartTvKey): Promise<boolean> {
    const adapter = this.getActiveAdapter();
    if (!adapter) return false;
    const ok = await adapter.sendKey(key);
    this.emitChange();
    return ok;
  }

  public async setVolume(vol: number): Promise<boolean> {
    const adapter = this.getActiveAdapter();
    if (!adapter || typeof adapter.setVolume !== 'function') return false;
    const ok = await adapter.setVolume(vol);
    this.emitChange();
    return ok;
  }

  public async setMute(muted: boolean): Promise<boolean> {
    const adapter = this.getActiveAdapter();
    if (!adapter) return false;
    const ok =
      typeof adapter.setMute === 'function'
        ? await adapter.setMute(muted)
        : await adapter.sendKey('MUTE');
    this.emitChange();
    return ok;
  }

  public getStatus(): SmartTvManagerStatus {
    const adapterStatuses: Record<SmartTvBrand, SmartTvAdapterStatus> = {
      vestel: this.adapters.vestel.getStatus(),
      lg_webos: this.adapters.lg_webos.getStatus(),
      samsung_tizen: this.adapters.samsung_tizen.getStatus(),
      android_tv: this.adapters.android_tv.getStatus()
    };

    const activeStatus = this.activeBrand ? adapterStatuses[this.activeBrand] : null;
    const savedHost = this.activeBrand ? this.savedDevices[this.activeBrand]?.host ?? null : null;

    return {
      activeBrand: this.activeBrand,
      activeHost: activeStatus?.host ?? savedHost,
      connected: activeStatus?.connected ?? false,
      discoveredDevices: this.discoveredDevices.map((d) => ({ ...d })),
      adapters: adapterStatuses
    };
  }

  public dispose(): void {
    for (const brand of SMART_TV_BRANDS) {
      this.adapters[brand].dispose();
    }
  }
}
