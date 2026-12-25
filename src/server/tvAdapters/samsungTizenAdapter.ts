import dgram from 'node:dgram';
import { WebSocket } from 'ws';
import { detectLanIpv4Addresses } from '../config.js';
import { isSafeLocalTvHost } from '../vestelTv.js';
import {
  WS_READY_STATE_OPEN,
  assertSafeLocalTvHost,
  rawWsDataToString,
  type DiscoveredTvDevice,
  type SmartTvAdapter,
  type SmartTvAdapterStatus,
  type SmartTvKey,
  type TvWebSocketFactory,
  type TvWebSocketLike,
  type TvWebSocketOptions
} from './types.js';

export const SAMSUNG_TIZEN_WS_PORT = 8001;
export const SAMSUNG_TIZEN_WSS_PORT = 8002;
export const DEFAULT_SAMSUNG_APP_NAME = 'ScreenMote';

const SSDP_MULTICAST_ADDR = '239.255.255.250';
const SSDP_PORT = 1900;
const SAMSUNG_SSDP_ST = 'urn:samsung.com:device:RemoteControlReceiver:1';

export const SAMSUNG_TIZEN_KEY_MAP: Record<SmartTvKey, string> = {
  POWER: 'KEY_POWER',
  VOL_UP: 'KEY_VOLUP',
  VOL_DOWN: 'KEY_VOLDOWN',
  MUTE: 'KEY_MUTE',
  UP: 'KEY_UP',
  DOWN: 'KEY_DOWN',
  LEFT: 'KEY_LEFT',
  RIGHT: 'KEY_RIGHT',
  OK: 'KEY_ENTER',
  BACK: 'KEY_RETURN',
  HOME: 'KEY_HOME',
  MENU: 'KEY_MENU',
  SOURCE: 'KEY_SOURCE',
  CH_UP: 'KEY_CHUP',
  CH_DOWN: 'KEY_CHDOWN',
  PLAY_PAUSE: 'KEY_PLAY_PAUSE'
};

export interface SamsungRestDeviceInfo {
  host: string;
  name: string;
  model?: string;
  tokenAuthSupport: boolean;
}

export interface SamsungRemoteKeyPayload {
  method: 'ms.remote.control';
  params: {
    Cmd: 'Click' | 'Press' | 'Release';
    DataOfCmd: string;
    Option: 'false';
    TypeOfRemote: 'SendRemoteKey';
  };
}

export interface SamsungTizenAdapterOptions {
  appName?: string;
  useTls?: boolean;
  port?: number;
  token?: string | null;
  connectTimeoutMs?: number;
  fetchImpl?: typeof fetch;
  webSocketFactory?: TvWebSocketFactory;
  discoverImpl?: () => Promise<DiscoveredTvDevice[]>;
  onToken?: (host: string, token: string) => void;
}

export function encodeSamsungAppName(appName = DEFAULT_SAMSUNG_APP_NAME): string {
  const clean = appName.trim() || DEFAULT_SAMSUNG_APP_NAME;
  return Buffer.from(clean, 'utf8').toString('base64');
}

export function buildSamsungWsUrl(
  host: string,
  options?: {
    appName?: string;
    useTls?: boolean;
    port?: number;
    token?: string | null;
  }
): string {
  const cleanHost = assertSafeLocalTvHost(host);
  const useTls = options?.useTls ?? false;
  const protocol = useTls ? 'wss' : 'ws';
  const port = options?.port ?? (useTls ? SAMSUNG_TIZEN_WSS_PORT : SAMSUNG_TIZEN_WS_PORT);
  const encodedName = encodeURIComponent(encodeSamsungAppName(options?.appName));
  const tokenParam =
    useTls && options?.token && options.token.trim().length > 0
      ? `&token=${encodeURIComponent(options.token.trim())}`
      : '';
  return `${protocol}://${cleanHost}:${port}/api/v2/channels/samsung.remote.control?name=${encodedName}${tokenParam}`;
}

export function buildSamsungKeyPayload(
  keyOrCode: SmartTvKey | string,
  cmd: 'Click' | 'Press' | 'Release' = 'Click'
): SamsungRemoteKeyPayload {
  const mapped =
    keyOrCode in SAMSUNG_TIZEN_KEY_MAP
      ? SAMSUNG_TIZEN_KEY_MAP[keyOrCode as SmartTvKey]
      : keyOrCode;
  return {
    method: 'ms.remote.control',
    params: {
      Cmd: cmd,
      DataOfCmd: mapped,
      Option: 'false',
      TypeOfRemote: 'SendRemoteKey'
    }
  };
}

function defaultWebSocketFactory(url: string, options?: TvWebSocketOptions): TvWebSocketLike {
  return new WebSocket(url, {
    rejectUnauthorized: options?.rejectUnauthorized ?? false,
    handshakeTimeout: options?.handshakeTimeout ?? 4000
  }) as unknown as TvWebSocketLike;
}

export class SamsungTizenAdapter implements SmartTvAdapter {
  public readonly brand = 'samsung_tizen' as const;
  public readonly displayName = 'Samsung Tizen';

  private readonly appName: string;
  private readonly defaultUseTls: boolean;
  private readonly customPort?: number;
  private readonly connectTimeoutMs: number;
  private readonly fetchImpl: typeof fetch;
  private readonly webSocketFactory: TvWebSocketFactory;
  private readonly discoverImpl?: () => Promise<DiscoveredTvDevice[]>;
  private readonly onToken?: (host: string, token: string) => void;

  private host: string | null = null;
  private token: string | null;
  private useTls: boolean;
  private connected = false;
  private paired = false;
  private discovering = false;
  private lastError: string | null = null;
  private muted = false;
  private deviceName: string | null = null;
  private socket: TvWebSocketLike | null = null;

  constructor(options: SamsungTizenAdapterOptions = {}) {
    this.appName = options.appName?.trim() || DEFAULT_SAMSUNG_APP_NAME;
    this.defaultUseTls = options.useTls ?? false;
    this.useTls = this.defaultUseTls;
    this.customPort = options.port;
    this.token = options.token?.trim() || null;
    this.connectTimeoutMs = options.connectTimeoutMs ?? 5000;
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.webSocketFactory = options.webSocketFactory ?? defaultWebSocketFactory;
    this.discoverImpl = options.discoverImpl;
    this.onToken = options.onToken;
  }

  public getToken(): string | null {
    return this.token;
  }

  public setToken(token: string | null): void {
    this.token = token?.trim() || null;
  }

  public getStatus(): SmartTvAdapterStatus {
    return {
      brand: this.brand,
      displayName: this.displayName,
      host: this.host,
      connected: this.connected && Boolean(this.host),
      paired: this.paired,
      discovering: this.discovering,
      lastError: this.lastError,
      muted: this.muted,
      deviceName: this.deviceName
    };
  }

  public async probeDevice(host: string): Promise<SamsungRestDeviceInfo | null> {
    if (!isSafeLocalTvHost(host)) {
      this.lastError =
        'Invalid Samsung TV host. Only private RFC1918 LAN IPv4 addresses and .local hostnames are allowed.';
      return null;
    }

    const cleanHost = host.trim();
    const url = `http://${cleanHost}:${SAMSUNG_TIZEN_WS_PORT}/api/v2/`;
    try {
      const res = await this.fetchImpl(url, {
        method: 'GET',
        signal: AbortSignal.timeout(Math.min(this.connectTimeoutMs, 2500))
      });
      if (!res.ok) return null;
      const json = (await res.json()) as {
        name?: string;
        device?: {
          name?: string;
          modelName?: string;
          TokenAuthSupport?: string | boolean;
        };
      };
      const name =
        json.device?.name?.trim() || json.name?.trim() || `Samsung Tizen TV (${cleanHost})`;
      const model = json.device?.modelName?.trim() || undefined;
      const rawTokenAuth = json.device?.TokenAuthSupport;
      const tokenAuthSupport = rawTokenAuth === true || rawTokenAuth === 'true';
      return {
        host: cleanHost,
        name,
        model,
        tokenAuthSupport
      };
    } catch {
      return null;
    }
  }

  public async discover(): Promise<DiscoveredTvDevice[]> {
    if (this.discovering) return [];
    this.discovering = true;
    try {
      if (this.discoverImpl) {
        const devices = await this.discoverImpl();
        return devices.filter((d) => isSafeLocalTvHost(d.host));
      }
      if (process.env.VITEST === 'true') {
        return [];
      }
      return await this.runSsdpDiscovery();
    } finally {
      this.discovering = false;
    }
  }

  private async runSsdpDiscovery(): Promise<DiscoveredTvDevice[]> {
    const candidateHosts = new Set<string>();
    const localIps = detectLanIpv4Addresses();
    const bindIps: Array<string | undefined> = localIps.length > 0 ? localIps : [undefined];

    await Promise.all(
      bindIps.map(
        (bindIp) =>
          new Promise<void>((resolve) => {
            const udp = dgram.createSocket({ type: 'udp4', reuseAddr: true });
            let closed = false;
            const finish = () => {
              if (closed) return;
              closed = true;
              try {
                udp.close();
              } catch {
                // ignore
              }
              resolve();
            };

            const timer = setTimeout(finish, 1400);
            timer.unref?.();

            udp.on('error', () => {
              clearTimeout(timer);
              finish();
            });

            udp.on('message', (buf, rinfo) => {
              const text = buf.toString('utf8');
              if (isSafeLocalTvHost(rinfo.address) && /samsung|tizen/i.test(text)) {
                candidateHosts.add(rinfo.address);
              }
            });

            const query = Buffer.from(
              [
                'M-SEARCH * HTTP/1.1',
                `HOST: ${SSDP_MULTICAST_ADDR}:${SSDP_PORT}`,
                'MAN: "ssdp:discover"',
                'MX: 1',
                `ST: ${SAMSUNG_SSDP_ST}`,
                '',
                ''
              ].join('\r\n'),
              'utf8'
            );

            try {
              udp.bind(0, bindIp, () => {
                try {
                  udp.setMulticastTTL(2);
                  udp.send(query, 0, query.length, SSDP_PORT, SSDP_MULTICAST_ADDR);
                } catch {
                  clearTimeout(timer);
                  finish();
                }
              });
            } catch {
              clearTimeout(timer);
              finish();
            }
          })
      )
    );

    const results: DiscoveredTvDevice[] = [];
    for (const host of candidateHosts) {
      const info = await this.probeDevice(host);
      results.push({
        brand: this.brand,
        host,
        name: info?.name ?? `Samsung Tizen TV (${host})`,
        model: info?.model,
        port: info?.tokenAuthSupport ? SAMSUNG_TIZEN_WSS_PORT : SAMSUNG_TIZEN_WS_PORT,
        requiresPairing: info?.tokenAuthSupport ?? true
      });
    }

    return results;
  }

  public async connect(host: string): Promise<boolean> {
    if (!isSafeLocalTvHost(host)) {
      this.connected = false;
      this.paired = false;
      this.lastError =
        'Invalid Samsung TV host. Only private RFC1918 LAN IPv4 addresses and .local hostnames are allowed.';
      return false;
    }

    const cleanHost = host.trim();
    this.closeSocket();
    this.host = cleanHost;
    this.lastError = null;

    // Optional REST probe to detect model name & whether WSS :8002 token auth is required
    const info = await this.probeDevice(cleanHost);
    this.deviceName = info?.name ?? `Samsung Tizen (${cleanHost})`;
    this.useTls = this.defaultUseTls || Boolean(info?.tokenAuthSupport) || Boolean(this.token);

    const url = buildSamsungWsUrl(cleanHost, {
      appName: this.appName,
      useTls: this.useTls,
      port: this.customPort,
      token: this.token
    });

    return new Promise<boolean>((resolve) => {
      let settled = false;
      const done = (ok: boolean) => {
        if (settled) return;
        settled = true;
        resolve(ok);
      };

      let ws: TvWebSocketLike;
      try {
        ws = this.webSocketFactory(url, {
          rejectUnauthorized: false,
          handshakeTimeout: this.connectTimeoutMs
        });
      } catch (err) {
        this.lastError = err instanceof Error ? err.message : 'Failed to create Samsung socket';
        this.connected = false;
        done(false);
        return;
      }

      this.socket = ws;

      const timer = setTimeout(() => {
        this.lastError = `Connection to Samsung TV (${cleanHost}) timed out.`;
        this.connected = false;
        this.closeSocket();
        done(false);
      }, this.connectTimeoutMs);
      timer.unref?.();

      ws.on('open', () => {
        this.connected = true;
        // Wait briefly for ms.channel.connect event; older non-token TVs may not emit it immediately.
        if (!this.useTls) {
          clearTimeout(timer);
          this.paired = true;
          done(true);
        }
      });

      ws.on('message', (raw) => {
        const text = rawWsDataToString(raw);
        let parsed: { event?: string; data?: { token?: string } };
        try {
          parsed = JSON.parse(text) as { event?: string; data?: { token?: string } };
        } catch {
          return;
        }

        if (parsed.event === 'ms.channel.connect') {
          clearTimeout(timer);
          this.connected = true;
          this.paired = true;
          this.lastError = null;
          if (typeof parsed.data?.token === 'string' && parsed.data.token.trim().length > 0) {
            this.token = parsed.data.token.trim();
            this.onToken?.(cleanHost, this.token);
          }
          done(true);
        } else if (
          parsed.event === 'ms.channel.unauthorized' ||
          parsed.event === 'ms.channel.timeOut'
        ) {
          clearTimeout(timer);
          this.paired = false;
          this.lastError = `Samsung TV rejected remote pairing (${parsed.event}).`;
          done(false);
        }
      });

      ws.on('error', (err) => {
        clearTimeout(timer);
        this.connected = false;
        this.lastError = err.message || 'Samsung Tizen WebSocket error';
        done(false);
      });

      ws.on('close', () => {
        clearTimeout(timer);
        this.connected = false;
        if (this.socket === ws) {
          this.socket = null;
        }
        done(false);
      });
    });
  }

  public async sendKey(key: SmartTvKey): Promise<boolean> {
    if (!this.host || !isSafeLocalTvHost(this.host)) {
      this.lastError = 'Samsung TV host is not configured.';
      return false;
    }

    if (!this.socket || this.socket.readyState !== WS_READY_STATE_OPEN) {
      const ok = await this.connect(this.host);
      if (!ok) return false;
    }

    const payload = buildSamsungKeyPayload(key);
    try {
      this.socket!.send(JSON.stringify(payload));
      if (key === 'MUTE') {
        this.muted = !this.muted;
      }
      this.lastError = null;
      return true;
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : 'Failed to send Samsung key command';
      return false;
    }
  }

  public async setMute(muted: boolean): Promise<boolean> {
    const target = Boolean(muted);
    if (this.muted === target && this.connected) {
      return true;
    }
    const ok = await this.sendKey('MUTE');
    if (ok) {
      this.muted = target;
    }
    return ok;
  }

  private closeSocket(): void {
    if (this.socket) {
      try {
        this.socket.close();
      } catch {
        // ignore
      }
      this.socket = null;
    }
  }

  public dispose(): void {
    this.closeSocket();
    this.connected = false;
  }
}
