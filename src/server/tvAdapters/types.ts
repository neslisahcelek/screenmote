import { isSafeLocalTvHost } from '../vestelTv.js';

export type SmartTvBrand = 'vestel' | 'lg_webos' | 'samsung_tizen' | 'android_tv';

export const SMART_TV_BRANDS: readonly SmartTvBrand[] = [
  'vestel',
  'lg_webos',
  'samsung_tizen',
  'android_tv'
] as const;

export type SmartTvKey =
  | 'POWER'
  | 'VOL_UP'
  | 'VOL_DOWN'
  | 'MUTE'
  | 'UP'
  | 'DOWN'
  | 'LEFT'
  | 'RIGHT'
  | 'OK'
  | 'BACK'
  | 'HOME'
  | 'MENU'
  | 'SOURCE'
  | 'CH_UP'
  | 'CH_DOWN'
  | 'PLAY_PAUSE';

export const SMART_TV_KEYS: readonly SmartTvKey[] = [
  'POWER',
  'VOL_UP',
  'VOL_DOWN',
  'MUTE',
  'UP',
  'DOWN',
  'LEFT',
  'RIGHT',
  'OK',
  'BACK',
  'HOME',
  'MENU',
  'SOURCE',
  'CH_UP',
  'CH_DOWN',
  'PLAY_PAUSE'
] as const;

export interface DiscoveredTvDevice {
  brand: SmartTvBrand;
  host: string;
  name: string;
  model?: string;
  port?: number;
  requiresPairing?: boolean;
}

export interface SmartTvAdapterStatus {
  brand: SmartTvBrand;
  displayName: string;
  host: string | null;
  connected: boolean;
  paired: boolean;
  discovering: boolean;
  lastError: string | null;
  volume?: number;
  muted?: boolean;
  deviceName?: string | null;
}

export interface SmartTvAdapter {
  readonly brand: SmartTvBrand;
  readonly displayName: string;
  discover(): Promise<DiscoveredTvDevice[]>;
  connect(host: string): Promise<boolean>;
  sendKey(key: SmartTvKey): Promise<boolean>;
  setVolume?(vol: number): Promise<boolean>;
  setMute?(muted: boolean): Promise<boolean>;
  getStatus(): SmartTvAdapterStatus;
  dispose(): void;
}

export const WS_READY_STATE_OPEN = 1;

export interface TvWebSocketLike {
  readonly readyState: number;
  send(data: string): void;
  close(code?: number, reason?: string): void;
  on(event: 'open', listener: () => void): unknown;
  on(event: 'message', listener: (data: unknown) => void): unknown;
  on(event: 'error', listener: (error: Error) => void): unknown;
  on(event: 'close', listener: () => void): unknown;
  removeListener?(event: string, listener: (...args: unknown[]) => void): unknown;
}

export interface TvWebSocketOptions {
  rejectUnauthorized?: boolean;
  handshakeTimeout?: number;
}

export type TvWebSocketFactory = (
  url: string,
  options?: TvWebSocketOptions
) => TvWebSocketLike;

const BRAND_SET = new Set<string>(SMART_TV_BRANDS);
const KEY_SET = new Set<string>(SMART_TV_KEYS);

export function isSmartTvBrand(value: unknown): value is SmartTvBrand {
  return typeof value === 'string' && BRAND_SET.has(value);
}

export function isSmartTvKey(value: unknown): value is SmartTvKey {
  return typeof value === 'string' && KEY_SET.has(value);
}

export function assertSafeLocalTvHost(host: string | null | undefined): string {
  if (!isSafeLocalTvHost(host)) {
    throw new Error(
      `Unsafe or invalid local TV host rejected (RFC1918 LAN or .local required): "${String(host ?? '')}"`
    );
  }
  return host.trim();
}

export function rawWsDataToString(data: unknown): string {
  if (typeof data === 'string') return data;
  if (Buffer.isBuffer(data)) return data.toString('utf8');
  if (Array.isArray(data)) {
    return Buffer.concat(
      data.map((chunk) => (Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk))))
    ).toString('utf8');
  }
  if (data instanceof ArrayBuffer) {
    return Buffer.from(data).toString('utf8');
  }
  return String(data ?? '');
}
