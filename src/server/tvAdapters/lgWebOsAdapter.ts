import dgram from 'node:dgram';
import { WebSocket } from 'ws';
import { clampInteger } from '../../shared/protocol.js';
import { detectLanIpv4Addresses } from '../config.js';
import { isSafeLocalTvHost } from '../vestelTv.js';
import {
  WS_READY_STATE_OPEN,
  rawWsDataToString,
  type DiscoveredTvDevice,
  type SmartTvAdapter,
  type SmartTvAdapterStatus,
  type SmartTvKey,
  type TvWebSocketFactory,
  type TvWebSocketLike,
  type TvWebSocketOptions
} from './types.js';

export const LG_WEBOS_WS_PORT = 3000;
export const LG_WEBOS_WSS_PORT = 3001;

const SSDP_MULTICAST_ADDR = '239.255.255.250';
const SSDP_PORT = 1900;
const LG_SSDP_ST = 'urn:lge-com:service:webos-second-screen:1';

export const LG_SSAP_URIS = {
  SET_VOLUME: 'ssap://audio/setVolume',
  VOLUME_UP: 'ssap://audio/volumeUp',
  VOLUME_DOWN: 'ssap://audio/volumeDown',
  SET_MUTE: 'ssap://audio/setMute',
  GET_VOLUME: 'ssap://audio/getVolume',
  TURN_OFF: 'ssap://system/turnOff',
  LAUNCH_APP: 'ssap://system.launcher/launch',
  CHANNEL_UP: 'ssap://tv/channelUp',
  CHANNEL_DOWN: 'ssap://tv/channelDown',
  MEDIA_PLAY: 'ssap://media.controls/play',
  MEDIA_PAUSE: 'ssap://media.controls/pause',
  GET_POINTER_SOCKET: 'ssap://com.webos.service.networkinput/getPointerInputSocket'
} as const;

export const LG_POINTER_BUTTON_MAP: Partial<Record<SmartTvKey, string>> = {
  UP: 'UP',
  DOWN: 'DOWN',
  LEFT: 'LEFT',
  RIGHT: 'RIGHT',
  OK: 'ENTER',
  BACK: 'BACK',
  HOME: 'HOME',
  MENU: 'MENU',
  SOURCE: 'INPUT_HUB'
};

export interface LgSsapMessage {
  id: string;
  type: 'register' | 'request' | 'subscribe' | 'unsubscribe';
  uri?: string;
  payload?: Record<string, unknown>;
}

interface LgSsapResponse {
  id?: string;
  type?: string;
  error?: string;
  payload?: Record<string, unknown>;
}

interface PendingSsapRequest {
  resolve: (res: LgSsapResponse) => void;
  reject: (err: Error) => void;
  timer: NodeJS.Timeout;
  expectRegistered?: boolean;
}

export interface LgWebOsAdapterOptions {
  port?: number;
  useTls?: boolean;
  clientKey?: string | null;
  requestTimeoutMs?: number;
  webSocketFactory?: TvWebSocketFactory;
  discoverImpl?: () => Promise<DiscoveredTvDevice[]>;
  onClientKey?: (host: string, clientKey: string) => void;
}

const LG_PAIRING_MANIFEST = {
  manifestVersion: 1,
  appVersion: '1.0.0',
  signed: {
    created: '20250101',
    appId: 'com.screenmote.remote',
    vendorId: 'com.screenmote',
    localizedAppNames: {
      '': 'ScreenMote Remote'
    },
    localizedVendorNames: {
      '': 'ScreenMote'
    },
    permissions: [
      'LAUNCH',
      'CONTROL_AUDIO',
      'CONTROL_DISPLAY',
      'CONTROL_INPUT_JOYSTICK',
      'CONTROL_INPUT_MEDIA_PLAYBACK',
      'CONTROL_INPUT_TV',
      'CONTROL_POWER',
      'READ_AUDIO_STATUS',
      'READ_CURRENT_CHANNEL',
      'READ_INPUT_DEVICE_LIST',
      'CONTROL_MOUSE_AND_KEYBOARD'
    ],
    serial: '2f930e2d2cfe083771f68e4fe7bb07'
  },
  permissions: [
    'LAUNCH',
    'CONTROL_AUDIO',
    'CONTROL_DISPLAY',
    'CONTROL_INPUT_JOYSTICK',
    'CONTROL_INPUT_MEDIA_PLAYBACK',
    'CONTROL_INPUT_TV',
    'CONTROL_POWER',
    'READ_AUDIO_STATUS',
    'READ_CURRENT_CHANNEL',
    'READ_INPUT_DEVICE_LIST',
    'CONTROL_MOUSE_AND_KEYBOARD'
  ]
};

export function buildLgRegisterMessage(id: string, clientKey?: string | null): LgSsapMessage {
  const payload: Record<string, unknown> = {
    forcePairing: false,
    pairingType: 'PROMPT',
    manifest: LG_PAIRING_MANIFEST
  };
  if (clientKey && clientKey.trim().length > 0) {
    payload['client-key'] = clientKey.trim();
  }
  return {
    id,
    type: 'register',
    payload
  };
}

export function buildLgSsapRequest(
  id: string,
  uri: string,
  payload?: Record<string, unknown>
): LgSsapMessage {
  const msg: LgSsapMessage = {
    id,
    type: 'request',
    uri
  };
  if (payload && Object.keys(payload).length > 0) {
    msg.payload = payload;
  }
  return msg;
}

export function buildLgPointerButtonFrame(buttonName: string): string {
  return `type:button\nname:${buttonName}\n\n`;
}

function defaultWebSocketFactory(url: string, options?: TvWebSocketOptions): TvWebSocketLike {
  return new WebSocket(url, {
    rejectUnauthorized: options?.rejectUnauthorized ?? false,
    handshakeTimeout: options?.handshakeTimeout ?? 4000
  }) as unknown as TvWebSocketLike;
}

export class LgWebOsAdapter implements SmartTvAdapter {
  public readonly brand = 'lg_webos' as const;
  public readonly displayName = 'LG webOS';

  private readonly port: number;
  private readonly useTls: boolean;
  private readonly requestTimeoutMs: number;
  private readonly webSocketFactory: TvWebSocketFactory;
  private readonly discoverImpl?: () => Promise<DiscoveredTvDevice[]>;
  private readonly onClientKey?: (host: string, clientKey: string) => void;

  private host: string | null = null;
  private clientKey: string | null;
  private connected = false;
  private paired = false;
  private discovering = false;
  private lastError: string | null = null;
  private volume: number | undefined;
  private muted = false;
  private mediaPaused = false;
  private deviceName: string | null = null;

  private socket: TvWebSocketLike | null = null;
  private pointerSocket: TvWebSocketLike | null = null;
  private msgSeq = 0;
  private pending = new Map<string, PendingSsapRequest>();

  constructor(options: LgWebOsAdapterOptions = {}) {
    this.useTls = options.useTls ?? false;
    this.port = options.port ?? (this.useTls ? LG_WEBOS_WSS_PORT : LG_WEBOS_WS_PORT);
    this.clientKey = options.clientKey?.trim() || null;
    this.requestTimeoutMs = options.requestTimeoutMs ?? 5000;
    this.webSocketFactory = options.webSocketFactory ?? defaultWebSocketFactory;
    this.discoverImpl = options.discoverImpl;
    this.onClientKey = options.onClientKey;
  }

  public getClientKey(): string | null {
    return this.clientKey;
  }

  public setClientKey(clientKey: string | null): void {
    this.clientKey = clientKey?.trim() || null;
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
      volume: this.volume,
      muted: this.muted,
      deviceName: this.deviceName
    };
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
    const found = new Map<string, DiscoveredTvDevice>();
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
              const host = rinfo.address;
              if (!isSafeLocalTvHost(host)) return;
              if (/webos|lge-com|lg\s*smart/i.test(text)) {
                if (!found.has(host)) {
                  found.set(host, {
                    brand: this.brand,
                    host,
                    name: `LG webOS TV (${host})`,
                    port: this.port,
                    requiresPairing: true
                  });
                }
              }
            });

            const query = Buffer.from(
              [
                'M-SEARCH * HTTP/1.1',
                `HOST: ${SSDP_MULTICAST_ADDR}:${SSDP_PORT}`,
                'MAN: "ssdp:discover"',
                'MX: 1',
                `ST: ${LG_SSDP_ST}`,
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

    return Array.from(found.values());
  }

  public async connect(host: string): Promise<boolean> {
    if (!isSafeLocalTvHost(host)) {
      this.connected = false;
      this.paired = false;
      this.lastError =
        'Invalid LG TV host. Only private RFC1918 LAN IPv4 addresses and .local hostnames are allowed.';
      return false;
    }

    const cleanHost = host.trim();
    this.closeSockets();
    this.host = cleanHost;
    this.deviceName = `LG webOS (${cleanHost})`;
    this.lastError = null;

    const protocol = this.useTls ? 'wss' : 'ws';
    const url = `${protocol}://${cleanHost}:${this.port}`;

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
          handshakeTimeout: this.requestTimeoutMs
        });
      } catch (err) {
        this.lastError = err instanceof Error ? err.message : 'Failed to create LG webOS socket';
        this.connected = false;
        done(false);
        return;
      }

      this.socket = ws;

      const connectTimer = setTimeout(() => {
        this.lastError = `Connection to LG webOS TV (${cleanHost}) timed out.`;
        this.connected = false;
        this.closeSockets();
        done(false);
      }, this.requestTimeoutMs);
      connectTimer.unref?.();

      ws.on('open', () => {
        clearTimeout(connectTimer);
        this.connected = true;
        void this.performHandshake(cleanHost)
          .then((ok) => done(ok))
          .catch((err) => {
            this.lastError = err instanceof Error ? err.message : 'LG webOS handshake failed';
            done(false);
          });
      });

      ws.on('message', (raw) => {
        this.handleSocketMessage(rawWsDataToString(raw));
      });

      ws.on('error', (err) => {
        clearTimeout(connectTimer);
        this.lastError = err.message || 'LG webOS WebSocket error';
        this.connected = false;
        this.rejectAllPending(new Error(this.lastError));
        done(false);
      });

      ws.on('close', () => {
        clearTimeout(connectTimer);
        this.connected = false;
        this.rejectAllPending(new Error('LG webOS socket closed'));
        if (this.socket === ws) {
          this.socket = null;
        }
        done(false);
      });
    });
  }

  private async performHandshake(host: string): Promise<boolean> {
    const id = this.nextId('reg');
    const regMsg = buildLgRegisterMessage(id, this.clientKey);
    const res = await this.sendRawSsap(regMsg, true);
    if (res.type === 'registered') {
      const receivedKey =
        typeof res.payload?.['client-key'] === 'string' ? res.payload['client-key'].trim() : '';
      if (receivedKey) {
        this.clientKey = receivedKey;
        this.onClientKey?.(host, receivedKey);
      }
      this.paired = true;
      this.lastError = null;
      return true;
    }
    this.paired = false;
    this.lastError = res.error ?? 'LG webOS pairing was not completed.';
    return false;
  }

  private handleSocketMessage(rawText: string): void {
    let parsed: LgSsapResponse;
    try {
      parsed = JSON.parse(rawText) as LgSsapResponse;
    } catch {
      return;
    }

    const id = typeof parsed.id === 'string' ? parsed.id : '';
    const entry = id ? this.pending.get(id) : undefined;
    if (!entry) return;

    // During registration, TV first sends { type: "response", payload: { pairingType: "PROMPT" } }
    // before the final { type: "registered", payload: { "client-key": "..." } }.
    if (entry.expectRegistered && parsed.type === 'response') {
      return;
    }

    clearTimeout(entry.timer);
    this.pending.delete(id);

    if (parsed.type === 'error') {
      const msg = parsed.error || 'LG webOS returned an error';
      entry.reject(new Error(msg));
      return;
    }

    entry.resolve(parsed);
  }

  private nextId(prefix = 'req'): string {
    this.msgSeq += 1;
    return `${prefix}_${this.msgSeq}`;
  }

  private sendRawSsap(message: LgSsapMessage, expectRegistered = false): Promise<LgSsapResponse> {
    if (!this.socket || this.socket.readyState !== WS_READY_STATE_OPEN) {
      return Promise.reject(new Error('LG webOS TV is not connected'));
    }

    return new Promise<LgSsapResponse>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(message.id);
        reject(new Error(`LG webOS request ${message.id} timed out`));
      }, this.requestTimeoutMs);
      timer.unref?.();

      this.pending.set(message.id, { resolve, reject, timer, expectRegistered });

      try {
        this.socket!.send(JSON.stringify(message));
      } catch (err) {
        clearTimeout(timer);
        this.pending.delete(message.id);
        reject(err instanceof Error ? err : new Error('Failed to send LG SSAP message'));
      }
    });
  }

  public async sendSsapRequest(
    uri: string,
    payload?: Record<string, unknown>
  ): Promise<LgSsapResponse | null> {
    if (!this.host || !isSafeLocalTvHost(this.host)) {
      this.lastError = 'LG webOS TV host is not configured.';
      return null;
    }
    if (!this.socket || this.socket.readyState !== WS_READY_STATE_OPEN) {
      const ok = await this.connect(this.host);
      if (!ok) return null;
    }

    const msg = buildLgSsapRequest(this.nextId('ssap'), uri, payload);
    try {
      const res = await this.sendRawSsap(msg);
      this.lastError = null;
      return res;
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : 'LG SSAP command failed';
      return null;
    }
  }

  private async ensurePointerSocket(): Promise<TvWebSocketLike | null> {
    if (this.pointerSocket && this.pointerSocket.readyState === WS_READY_STATE_OPEN) {
      return this.pointerSocket;
    }

    const res = await this.sendSsapRequest(LG_SSAP_URIS.GET_POINTER_SOCKET);
    const socketPath = typeof res?.payload?.socketPath === 'string' ? res.payload.socketPath : '';
    if (!socketPath) {
      this.lastError = 'LG webOS did not return a pointer input socketPath.';
      return null;
    }

    // Strict SSRF check on the TV-provided socketPath URL before opening a WebSocket
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(socketPath);
    } catch {
      this.lastError = 'Invalid LG webOS pointer socket URL.';
      return null;
    }

    if (
      (parsedUrl.protocol !== 'ws:' && parsedUrl.protocol !== 'wss:') ||
      !isSafeLocalTvHost(parsedUrl.hostname)
    ) {
      this.lastError = 'Blocked unsafe LG webOS pointer socket host.';
      return null;
    }

    return new Promise<TvWebSocketLike | null>((resolve) => {
      let settled = false;
      const done = (sock: TvWebSocketLike | null) => {
        if (settled) return;
        settled = true;
        resolve(sock);
      };

      let sock: TvWebSocketLike;
      try {
        sock = this.webSocketFactory(parsedUrl.toString(), {
          rejectUnauthorized: false,
          handshakeTimeout: this.requestTimeoutMs
        });
      } catch (err) {
        this.lastError = err instanceof Error ? err.message : 'Pointer socket creation failed';
        done(null);
        return;
      }

      const timer = setTimeout(() => {
        try {
          sock.close();
        } catch {
          // ignore
        }
        done(null);
      }, this.requestTimeoutMs);
      timer.unref?.();

      sock.on('open', () => {
        clearTimeout(timer);
        this.pointerSocket = sock;
        done(sock);
      });

      sock.on('error', () => {
        clearTimeout(timer);
        if (this.pointerSocket === sock) this.pointerSocket = null;
        done(null);
      });

      sock.on('close', () => {
        clearTimeout(timer);
        if (this.pointerSocket === sock) this.pointerSocket = null;
        done(null);
      });
    });
  }

  public async launchApp(appId: string, params?: Record<string, unknown>): Promise<boolean> {
    const cleanAppId = appId.trim();
    if (!cleanAppId || cleanAppId.length > 128) return false;
    const payload: Record<string, unknown> = { id: cleanAppId };
    if (params) {
      payload.params = params;
    }
    const res = await this.sendSsapRequest(LG_SSAP_URIS.LAUNCH_APP, payload);
    return res !== null;
  }

  public async setVolume(vol: number): Promise<boolean> {
    const cleanVol = clampInteger(vol, 0, 100);
    const res = await this.sendSsapRequest(LG_SSAP_URIS.SET_VOLUME, { volume: cleanVol });
    if (!res) return false;
    this.volume = cleanVol;
    if (cleanVol > 0) this.muted = false;
    return true;
  }

  public async setMute(muted: boolean): Promise<boolean> {
    const nextMuted = Boolean(muted);
    const res = await this.sendSsapRequest(LG_SSAP_URIS.SET_MUTE, { mute: nextMuted });
    if (!res) return false;
    this.muted = nextMuted;
    return true;
  }

  public async sendKey(key: SmartTvKey): Promise<boolean> {
    switch (key) {
      case 'POWER':
        return (await this.sendSsapRequest(LG_SSAP_URIS.TURN_OFF)) !== null;
      case 'VOL_UP': {
        const res = await this.sendSsapRequest(LG_SSAP_URIS.VOLUME_UP);
        if (res && typeof this.volume === 'number') {
          this.volume = clampInteger(this.volume + 1, 0, 100);
        }
        return res !== null;
      }
      case 'VOL_DOWN': {
        const res = await this.sendSsapRequest(LG_SSAP_URIS.VOLUME_DOWN);
        if (res && typeof this.volume === 'number') {
          this.volume = clampInteger(this.volume - 1, 0, 100);
        }
        return res !== null;
      }
      case 'MUTE':
        return this.setMute(!this.muted);
      case 'CH_UP':
        return (await this.sendSsapRequest(LG_SSAP_URIS.CHANNEL_UP)) !== null;
      case 'CH_DOWN':
        return (await this.sendSsapRequest(LG_SSAP_URIS.CHANNEL_DOWN)) !== null;
      case 'HOME':
        return this.launchApp('com.webos.app.home');
      case 'PLAY_PAUSE': {
        const uri = this.mediaPaused ? LG_SSAP_URIS.MEDIA_PLAY : LG_SSAP_URIS.MEDIA_PAUSE;
        const res = await this.sendSsapRequest(uri);
        if (res) {
          this.mediaPaused = !this.mediaPaused;
          return true;
        }
        return false;
      }
      default: {
        const buttonName = LG_POINTER_BUTTON_MAP[key];
        if (!buttonName) return false;
        const pointer = await this.ensurePointerSocket();
        if (!pointer || pointer.readyState !== WS_READY_STATE_OPEN) {
          return false;
        }
        try {
          pointer.send(buildLgPointerButtonFrame(buttonName));
          this.lastError = null;
          return true;
        } catch (err) {
          this.lastError = err instanceof Error ? err.message : 'LG pointer button send failed';
          return false;
        }
      }
    }
  }

  private rejectAllPending(err: Error): void {
    for (const [id, entry] of this.pending.entries()) {
      clearTimeout(entry.timer);
      entry.reject(err);
      this.pending.delete(id);
    }
  }

  private closeSockets(): void {
    this.rejectAllPending(new Error('LG webOS connection closed'));
    if (this.pointerSocket) {
      try {
        this.pointerSocket.close();
      } catch {
        // ignore
      }
      this.pointerSocket = null;
    }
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
    this.closeSockets();
    this.connected = false;
  }
}
