import net from 'node:net';
import tls from 'node:tls';
import { isSafeLocalTvHost } from '../vestelTv.js';
import type {
  DiscoveredTvDevice,
  SmartTvAdapter,
  SmartTvAdapterStatus,
  SmartTvKey
} from './types.js';

export const ANDROID_TV_REMOTE_PORT = 6466;
export const ANDROID_TV_PAIRING_PORT = 6467;

export interface AndroidTvKeyMapping {
  keycodeName: string;
  keycodeNumber: number;
}

export const ANDROID_TV_KEY_MAP: Record<SmartTvKey, AndroidTvKeyMapping> = {
  POWER: { keycodeName: 'KEYCODE_POWER', keycodeNumber: 26 },
  VOL_UP: { keycodeName: 'KEYCODE_VOLUME_UP', keycodeNumber: 24 },
  VOL_DOWN: { keycodeName: 'KEYCODE_VOLUME_DOWN', keycodeNumber: 25 },
  MUTE: { keycodeName: 'KEYCODE_VOLUME_MUTE', keycodeNumber: 164 },
  UP: { keycodeName: 'KEYCODE_DPAD_UP', keycodeNumber: 19 },
  DOWN: { keycodeName: 'KEYCODE_DPAD_DOWN', keycodeNumber: 20 },
  LEFT: { keycodeName: 'KEYCODE_DPAD_LEFT', keycodeNumber: 21 },
  RIGHT: { keycodeName: 'KEYCODE_DPAD_RIGHT', keycodeNumber: 22 },
  OK: { keycodeName: 'KEYCODE_DPAD_CENTER', keycodeNumber: 23 },
  BACK: { keycodeName: 'KEYCODE_BACK', keycodeNumber: 4 },
  HOME: { keycodeName: 'KEYCODE_HOME', keycodeNumber: 3 },
  MENU: { keycodeName: 'KEYCODE_MENU', keycodeNumber: 82 },
  SOURCE: { keycodeName: 'KEYCODE_TV_INPUT', keycodeNumber: 178 },
  CH_UP: { keycodeName: 'KEYCODE_CHANNEL_UP', keycodeNumber: 166 },
  CH_DOWN: { keycodeName: 'KEYCODE_CHANNEL_DOWN', keycodeNumber: 167 },
  PLAY_PAUSE: { keycodeName: 'KEYCODE_MEDIA_PLAY_PAUSE', keycodeNumber: 85 }
};

export interface AndroidTvKeyCommand {
  key: SmartTvKey;
  keycodeName: string;
  keycodeNumber: number;
  direction: 'SHORT' | 'START_LONG' | 'END_LONG';
}

export interface AndroidTvProbeResult {
  host: string;
  reachable: boolean;
  remotePortOpen: boolean;
  pairingPortOpen: boolean;
}

export interface AndroidTvTransport {
  connect(host: string, port: number): Promise<boolean>;
  sendKeyCommand(command: AndroidTvKeyCommand): Promise<boolean>;
  disconnect(): void;
}

export type AndroidTvPortProbe = (
  host: string,
  port: number,
  timeoutMs: number
) => Promise<boolean>;

export interface AndroidTvAdapterOptions {
  remotePort?: number;
  pairingPort?: number;
  timeoutMs?: number;
  transport?: AndroidTvTransport;
  portProbeImpl?: AndroidTvPortProbe;
  discoverImpl?: () => Promise<DiscoveredTvDevice[]>;
}

function encodeVarint(value: number): number[] {
  const bytes: number[] = [];
  let v = value >>> 0;
  while (v >= 0x80) {
    bytes.push((v & 0x7f) | 0x80);
    v >>>= 7;
  }
  bytes.push(v);
  return bytes;
}

/**
 * Encodes an Android TV Remote Protocol v2 length-prefixed protobuf RemoteKeyInject frame:
 * RemoteMessage { remote_key_inject (field 10, wire type 2): RemoteKeyInject { key_code (1), direction (2) } }
 * Direction enum: START_LONG = 1, END_LONG = 2, SHORT = 3.
 */
export function encodeAndroidTvKeyInjectFrame(
  keycodeNumber: number,
  direction: AndroidTvKeyCommand['direction'] = 'SHORT'
): Buffer {
  const dirCode = direction === 'START_LONG' ? 1 : direction === 'END_LONG' ? 2 : 3;
  const inner = Buffer.from([
    0x08, // field 1, varint (key_code)
    ...encodeVarint(keycodeNumber),
    0x10, // field 2, varint (direction)
    ...encodeVarint(dirCode)
  ]);
  const outer = Buffer.from([
    0x52, // field 10, length-delimited (remote_key_inject)
    ...encodeVarint(inner.length),
    ...inner
  ]);
  return Buffer.concat([Buffer.from(encodeVarint(outer.length)), outer]);
}

function defaultTcpPortProbe(host: string, port: number, timeoutMs: number): Promise<boolean> {
  if (!isSafeLocalTvHost(host)) {
    return Promise.resolve(false);
  }
  return new Promise<boolean>((resolve) => {
    const socket = new net.Socket();
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(ok);
    };

    socket.setTimeout(timeoutMs);
    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false));
    socket.once('error', () => finish(false));
    socket.connect(port, host);
  });
}

export class DefaultAndroidTvTransport implements AndroidTvTransport {
  private socket: tls.TLSSocket | null = null;
  private readonly timeoutMs: number;

  constructor(timeoutMs = 3000) {
    this.timeoutMs = timeoutMs;
  }

  public async connect(host: string, port: number): Promise<boolean> {
    if (!isSafeLocalTvHost(host)) {
      return false;
    }
    this.disconnect();

    return new Promise<boolean>((resolve) => {
      let settled = false;
      const done = (ok: boolean) => {
        if (settled) return;
        settled = true;
        resolve(ok);
      };

      const sock = tls.connect({
        host,
        port,
        rejectUnauthorized: false,
        timeout: this.timeoutMs
      });

      const timer = setTimeout(() => {
        sock.destroy();
        done(false);
      }, this.timeoutMs);
      timer.unref?.();

      sock.once('secureConnect', () => {
        clearTimeout(timer);
        this.socket = sock;
        done(true);
      });

      sock.once('error', () => {
        clearTimeout(timer);
        sock.destroy();
        done(false);
      });

      sock.once('close', () => {
        clearTimeout(timer);
        if (this.socket === sock) {
          this.socket = null;
        }
        done(false);
      });
    });
  }

  public async sendKeyCommand(command: AndroidTvKeyCommand): Promise<boolean> {
    if (!this.socket || this.socket.destroyed) {
      return false;
    }

    const frame = encodeAndroidTvKeyInjectFrame(command.keycodeNumber, command.direction);
    return new Promise<boolean>((resolve) => {
      this.socket!.write(frame, (err) => {
        resolve(!err);
      });
    });
  }

  public disconnect(): void {
    if (this.socket) {
      this.socket.destroy();
      this.socket = null;
    }
  }
}

export class AndroidTvAdapter implements SmartTvAdapter {
  public readonly brand = 'android_tv' as const;
  public readonly displayName = 'Android TV / Google TV';

  private readonly remotePort: number;
  private readonly pairingPort: number;
  private readonly timeoutMs: number;
  private readonly transport: AndroidTvTransport;
  private readonly portProbeImpl: AndroidTvPortProbe;
  private readonly discoverImpl?: () => Promise<DiscoveredTvDevice[]>;

  private host: string | null = null;
  private connected = false;
  private paired = false;
  private discovering = false;
  private lastError: string | null = null;
  private muted = false;
  private deviceName: string | null = null;

  constructor(options: AndroidTvAdapterOptions = {}) {
    this.remotePort = options.remotePort ?? ANDROID_TV_REMOTE_PORT;
    this.pairingPort = options.pairingPort ?? ANDROID_TV_PAIRING_PORT;
    this.timeoutMs = options.timeoutMs ?? 2500;
    this.transport = options.transport ?? new DefaultAndroidTvTransport(this.timeoutMs);
    this.portProbeImpl = options.portProbeImpl ?? defaultTcpPortProbe;
    this.discoverImpl = options.discoverImpl;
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

  public async probeHost(host: string): Promise<AndroidTvProbeResult> {
    if (!isSafeLocalTvHost(host)) {
      this.lastError =
        'Invalid Android TV host. Only private RFC1918 LAN IPv4 addresses and .local hostnames are allowed.';
      return {
        host: String(host ?? ''),
        reachable: false,
        remotePortOpen: false,
        pairingPortOpen: false
      };
    }

    const cleanHost = host.trim();
    const probeTimeout = Math.min(this.timeoutMs, 1000);
    const [remotePortOpen, pairingPortOpen] = await Promise.all([
      this.portProbeImpl(cleanHost, this.remotePort, probeTimeout),
      this.portProbeImpl(cleanHost, this.pairingPort, probeTimeout)
    ]);

    return {
      host: cleanHost,
      reachable: remotePortOpen || pairingPortOpen,
      remotePortOpen,
      pairingPortOpen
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
      // If a host was previously configured, probe its Remote v2 ports (6466/6467)
      if (this.host && isSafeLocalTvHost(this.host)) {
        const probe = await this.probeHost(this.host);
        if (probe.reachable) {
          return [
            {
              brand: this.brand,
              host: probe.host,
              name: `Android TV (${probe.host})`,
              port: probe.remotePortOpen ? this.remotePort : this.pairingPort,
              requiresPairing: probe.pairingPortOpen
            }
          ];
        }
      }
      return [];
    } finally {
      this.discovering = false;
    }
  }

  public async connect(host: string): Promise<boolean> {
    if (!isSafeLocalTvHost(host)) {
      this.connected = false;
      this.paired = false;
      this.lastError =
        'Invalid Android TV host. Only private RFC1918 LAN IPv4 addresses and .local hostnames are allowed.';
      return false;
    }

    const cleanHost = host.trim();
    this.transport.disconnect();
    this.host = cleanHost;
    this.deviceName = `Android TV (${cleanHost})`;
    this.lastError = null;

    const ok = await this.transport.connect(cleanHost, this.remotePort);
    this.connected = ok;
    this.paired = ok;
    if (!ok) {
      this.lastError = `Could not connect to Android TV Remote Service on ${cleanHost}:${this.remotePort}.`;
    }
    return ok;
  }

  public async sendKey(key: SmartTvKey): Promise<boolean> {
    if (!this.host || !isSafeLocalTvHost(this.host)) {
      this.lastError = 'Android TV host is not configured.';
      return false;
    }

    const mapping = ANDROID_TV_KEY_MAP[key];
    if (!mapping) return false;

    if (!this.connected) {
      const ok = await this.connect(this.host);
      if (!ok) return false;
    }

    const command: AndroidTvKeyCommand = {
      key,
      keycodeName: mapping.keycodeName,
      keycodeNumber: mapping.keycodeNumber,
      direction: 'SHORT'
    };

    const sent = await this.transport.sendKeyCommand(command);
    if (sent) {
      if (key === 'MUTE') {
        this.muted = !this.muted;
      }
      this.lastError = null;
      return true;
    }

    this.connected = false;
    this.lastError = `Failed to send ${mapping.keycodeName} to Android TV (${this.host}).`;
    return false;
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

  public dispose(): void {
    this.transport.disconnect();
    this.connected = false;
  }
}
