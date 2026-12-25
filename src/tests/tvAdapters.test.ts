import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { VestelTvController } from '../server/vestelTv.js';
import {
  ANDROID_TV_KEY_MAP,
  ANDROID_TV_PAIRING_PORT,
  ANDROID_TV_REMOTE_PORT,
  AndroidTvAdapter,
  LG_POINTER_BUTTON_MAP,
  LG_SSAP_URIS,
  LgWebOsAdapter,
  SAMSUNG_TIZEN_KEY_MAP,
  SMART_TV_KEYS,
  SamsungTizenAdapter,
  SmartTvManager,
  VestelTvAdapter,
  WS_READY_STATE_OPEN,
  buildLgPointerButtonFrame,
  buildLgRegisterMessage,
  buildLgSsapRequest,
  buildSamsungKeyPayload,
  buildSamsungWsUrl,
  encodeAndroidTvKeyInjectFrame,
  encodeSamsungAppName,
  type AndroidTvKeyCommand,
  type AndroidTvTransport,
  type TvWebSocketLike
} from '../server/tvAdapters/index.js';

class MockWebSocket extends EventEmitter implements TvWebSocketLike {
  public readyState = 0;
  public readonly sent: string[] = [];
  public readonly url: string;
  public closed = false;

  constructor(url: string) {
    super();
    this.url = url;
  }

  public open(): void {
    this.readyState = WS_READY_STATE_OPEN;
    this.emit('open');
  }

  public send(data: string): void {
    this.sent.push(data);
    this.emit('sent', data);
  }

  public receiveJson(payload: unknown): void {
    this.emit('message', JSON.stringify(payload));
  }

  public close(): void {
    if (this.closed) return;
    this.closed = true;
    this.readyState = 3;
    this.emit('close');
  }
}

describe('Multi-Brand Smart TV Adapters', () => {
  const disposables: Array<{ dispose(): void }> = [];
  const tempFiles: string[] = [];

  afterEach(() => {
    while (disposables.length > 0) {
      disposables.pop()?.dispose();
    }
    while (tempFiles.length > 0) {
      const f = tempFiles.pop();
      if (f && fs.existsSync(f)) {
        fs.unlinkSync(f);
      }
    }
  });

  describe('SSRF & RFC1918 LAN Security Protection', () => {
    const unsafeHosts = [
      '8.8.8.8',
      '1.1.1.1',
      '169.254.169.254',
      '169.254.0.1',
      '127.0.0.1',
      'localhost',
      '::1',
      '0.0.0.0',
      'evil.example.com',
      'http://192.168.1.50'
    ];

    it('blocks unsafe hosts in LgWebOsAdapter before opening any socket', async () => {
      const wsFactory = vi.fn(() => new MockWebSocket('ws://blocked'));
      const adapter = new LgWebOsAdapter({ webSocketFactory: wsFactory });
      disposables.push(adapter);

      for (const host of unsafeHosts) {
        expect(await adapter.connect(host)).toBe(false);
        expect(adapter.getStatus().connected).toBe(false);
        expect(adapter.getStatus().lastError).toBeTruthy();
      }
      expect(wsFactory).not.toHaveBeenCalled();
    });

    it('blocks unsafe hosts in SamsungTizenAdapter (probe, connect, URL builder)', async () => {
      const fetchSpy = vi.fn<typeof fetch>();
      const wsFactory = vi.fn(() => new MockWebSocket('ws://blocked'));
      const adapter = new SamsungTizenAdapter({
        fetchImpl: fetchSpy,
        webSocketFactory: wsFactory
      });
      disposables.push(adapter);

      for (const host of unsafeHosts) {
        expect(await adapter.probeDevice(host)).toBeNull();
        expect(await adapter.connect(host)).toBe(false);
        expect(() => buildSamsungWsUrl(host)).toThrow();
      }
      expect(fetchSpy).not.toHaveBeenCalled();
      expect(wsFactory).not.toHaveBeenCalled();
    });

    it('blocks unsafe hosts in AndroidTvAdapter (probeHost & connect)', async () => {
      const probeSpy = vi.fn(async () => true);
      const transport: AndroidTvTransport = {
        connect: vi.fn(async () => true),
        sendKeyCommand: vi.fn(async () => true),
        disconnect: vi.fn()
      };
      const adapter = new AndroidTvAdapter({
        portProbeImpl: probeSpy,
        transport
      });
      disposables.push(adapter);

      for (const host of unsafeHosts) {
        const probe = await adapter.probeHost(host);
        expect(probe.reachable).toBe(false);
        expect(await adapter.connect(host)).toBe(false);
      }
      expect(probeSpy).not.toHaveBeenCalled();
      expect(transport.connect).not.toHaveBeenCalled();
    });

    it('blocks unsafe hosts in SmartTvManager.setActiveTv and strips unsafe hosts from persisted config', async () => {
      const configPath = path.join(
        os.tmpdir(),
        `smart-tvs-ssrf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.json`
      );
      tempFiles.push(configPath);
      fs.writeFileSync(
        configPath,
        JSON.stringify({
          activeBrand: 'lg_webos',
          devices: {
            lg_webos: { host: '169.254.169.254', clientKey: 'stolen' },
            samsung_tizen: { host: '192.168.1.44', token: 'ok-token' }
          }
        }),
        'utf8'
      );

      const manager = new SmartTvManager({ configFilePath: configPath });
      disposables.push(manager);

      expect(manager.getSavedDevice('lg_webos')).toBeNull();
      expect(manager.getSavedDevice('samsung_tizen')?.host).toBe('192.168.1.44');

      for (const host of ['8.8.8.8', '169.254.169.254', '127.0.0.1']) {
        const res = await manager.setActiveTv('samsung_tizen', host);
        expect(res.ok).toBe(false);
      }
    });
  });

  describe('LgWebOsAdapter', () => {
    it('formats SSAP register & request payloads accurately', () => {
      const regWithoutKey = buildLgRegisterMessage('reg_1');
      expect(regWithoutKey.type).toBe('register');
      expect(regWithoutKey.payload?.pairingType).toBe('PROMPT');
      expect(regWithoutKey.payload?.['client-key']).toBeUndefined();

      const regWithKey = buildLgRegisterMessage('reg_2', 'my-lg-client-key');
      expect(regWithKey.payload?.['client-key']).toBe('my-lg-client-key');

      const volReq = buildLgSsapRequest('ssap_1', LG_SSAP_URIS.SET_VOLUME, { volume: 35 });
      expect(volReq).toEqual({
        id: 'ssap_1',
        type: 'request',
        uri: 'ssap://audio/setVolume',
        payload: { volume: 35 }
      });

      expect(buildLgPointerButtonFrame('ENTER')).toBe('type:button\nname:ENTER\n\n');
    });

    it('completes SSAP pairing handshake, persists client-key, and sends SSAP + pointer commands', async () => {
      const sockets: MockWebSocket[] = [];
      const savedKeys: Array<{ host: string; key: string }> = [];

      const adapter = new LgWebOsAdapter({
        webSocketFactory: (url) => {
          const sock = new MockWebSocket(url);
          sockets.push(sock);
          queueMicrotask(() => sock.open());
          sock.on('sent', (raw: string) => {
            if (url.includes('pointer.sock')) return;
            const parsed = JSON.parse(raw) as { id: string; type: string; uri?: string };
            if (parsed.type === 'register') {
              // Simulate PROMPT response followed by registered confirmation
              sock.receiveJson({
                id: parsed.id,
                type: 'response',
                payload: { pairingType: 'PROMPT', returnValue: true }
              });
              sock.receiveJson({
                id: parsed.id,
                type: 'registered',
                payload: { 'client-key': 'lg-key-9988' }
              });
            } else if (parsed.uri === LG_SSAP_URIS.GET_POINTER_SOCKET) {
              sock.receiveJson({
                id: parsed.id,
                type: 'response',
                payload: {
                  returnValue: true,
                  socketPath: 'ws://192.168.1.60:3000/resources/abc/netinput.pointer.sock'
                }
              });
            } else {
              sock.receiveJson({
                id: parsed.id,
                type: 'response',
                payload: { returnValue: true }
              });
            }
          });
          return sock;
        },
        onClientKey: (host, key) => savedKeys.push({ host, key })
      });
      disposables.push(adapter);

      const ok = await adapter.connect('192.168.1.60');
      expect(ok).toBe(true);
      expect(sockets[0].url).toBe('ws://192.168.1.60:3000');
      expect(adapter.getClientKey()).toBe('lg-key-9988');
      expect(savedKeys).toEqual([{ host: '192.168.1.60', key: 'lg-key-9988' }]);
      expect(adapter.getStatus().paired).toBe(true);

      // Volume, mute, power, channel, launcher, and pointer input commands
      expect(await adapter.setVolume(42)).toBe(true);
      expect(adapter.getStatus().volume).toBe(42);
      expect(await adapter.setMute(true)).toBe(true);
      expect(adapter.getStatus().muted).toBe(true);
      expect(await adapter.sendKey('POWER')).toBe(true);
      expect(await adapter.sendKey('HOME')).toBe(true);
      expect(await adapter.sendKey('CH_UP')).toBe(true);
      expect(await adapter.sendKey('CH_DOWN')).toBe(true);
      expect(await adapter.sendKey('OK')).toBe(true);
      expect(await adapter.sendKey('UP')).toBe(true);

      const mainMessages = sockets[0].sent.map((m) => JSON.parse(m) as { uri?: string; payload?: Record<string, unknown> });
      expect(mainMessages.some((m) => m.uri === 'ssap://audio/setVolume' && m.payload?.volume === 42)).toBe(true);
      expect(mainMessages.some((m) => m.uri === 'ssap://audio/setMute' && m.payload?.mute === true)).toBe(true);
      expect(mainMessages.some((m) => m.uri === 'ssap://system/turnOff')).toBe(true);
      expect(mainMessages.some((m) => m.uri === 'ssap://system.launcher/launch' && m.payload?.id === 'com.webos.app.home')).toBe(true);
      expect(mainMessages.some((m) => m.uri === 'ssap://tv/channelUp')).toBe(true);
      expect(mainMessages.some((m) => m.uri === 'ssap://tv/channelDown')).toBe(true);

      // Pointer socket should have received ENTER and UP button frames
      expect(sockets).toHaveLength(2);
      expect(sockets[1].sent).toEqual([
        `type:button\nname:${LG_POINTER_BUTTON_MAP.OK}\n\n`,
        `type:button\nname:${LG_POINTER_BUTTON_MAP.UP}\n\n`
      ]);
    });

    it('rejects malicious non-LAN pointer socketPath returned by TV (SSRF defense)', async () => {
      const sockets: MockWebSocket[] = [];
      const adapter = new LgWebOsAdapter({
        webSocketFactory: (url) => {
          const sock = new MockWebSocket(url);
          sockets.push(sock);
          queueMicrotask(() => sock.open());
          sock.on('sent', (raw: string) => {
            const parsed = JSON.parse(raw) as { id: string; type: string; uri?: string };
            if (parsed.type === 'register') {
              sock.receiveJson({ id: parsed.id, type: 'registered', payload: { 'client-key': 'k1' } });
            } else if (parsed.uri === LG_SSAP_URIS.GET_POINTER_SOCKET) {
              sock.receiveJson({
                id: parsed.id,
                type: 'response',
                payload: { socketPath: 'ws://169.254.169.254:3000/pointer.sock' }
              });
            }
          });
          return sock;
        }
      });
      disposables.push(adapter);

      expect(await adapter.connect('192.168.1.61')).toBe(true);
      expect(await adapter.sendKey('OK')).toBe(false);
      expect(sockets).toHaveLength(1);
      expect(adapter.getStatus().lastError).toContain('Blocked unsafe');
    });
  });

  describe('SamsungTizenAdapter', () => {
    it('encodes app name as base64, builds WS/WSS URLs, and maps all SmartTvKeys', () => {
      expect(encodeSamsungAppName('ScreenMote')).toBe(
        Buffer.from('ScreenMote', 'utf8').toString('base64')
      );

      const wsUrl = buildSamsungWsUrl('192.168.1.70');
      expect(wsUrl).toBe(
        `ws://192.168.1.70:8001/api/v2/channels/samsung.remote.control?name=${encodeURIComponent('U2NyZWVuTW90ZQ==')}`
      );

      const wssUrl = buildSamsungWsUrl('192.168.1.70', { useTls: true, token: 'tok-12345' });
      expect(wssUrl).toBe(
        `wss://192.168.1.70:8002/api/v2/channels/samsung.remote.control?name=${encodeURIComponent('U2NyZWVuTW90ZQ==')}&token=tok-12345`
      );

      for (const key of SMART_TV_KEYS) {
        expect(SAMSUNG_TIZEN_KEY_MAP[key]).toMatch(/^KEY_/);
      }

      expect(SAMSUNG_TIZEN_KEY_MAP.POWER).toBe('KEY_POWER');
      expect(SAMSUNG_TIZEN_KEY_MAP.VOL_UP).toBe('KEY_VOLUP');
      expect(SAMSUNG_TIZEN_KEY_MAP.VOL_DOWN).toBe('KEY_VOLDOWN');
      expect(SAMSUNG_TIZEN_KEY_MAP.MUTE).toBe('KEY_MUTE');
      expect(SAMSUNG_TIZEN_KEY_MAP.SOURCE).toBe('KEY_SOURCE');
      expect(SAMSUNG_TIZEN_KEY_MAP.UP).toBe('KEY_UP');
      expect(SAMSUNG_TIZEN_KEY_MAP.OK).toBe('KEY_ENTER');
      expect(SAMSUNG_TIZEN_KEY_MAP.BACK).toBe('KEY_RETURN');
      expect(SAMSUNG_TIZEN_KEY_MAP.HOME).toBe('KEY_HOME');

      expect(buildSamsungKeyPayload('OK')).toEqual({
        method: 'ms.remote.control',
        params: {
          Cmd: 'Click',
          DataOfCmd: 'KEY_ENTER',
          Option: 'false',
          TypeOfRemote: 'SendRemoteKey'
        }
      });
    });

    it('probes REST /api/v2/, upgrades to WSS :8002 on TokenAuthSupport, saves token, and sends keys', async () => {
      const sockets: MockWebSocket[] = [];
      const savedTokens: Array<{ host: string; token: string }> = [];

      const fakeFetch: typeof fetch = async (input) => {
        expect(String(input)).toBe('http://192.168.1.75:8001/api/v2/');
        return new Response(
          JSON.stringify({
            device: {
              name: '[TV] Samsung QLED 65',
              modelName: 'QE65Q80C',
              TokenAuthSupport: 'true'
            }
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      };

      const adapter = new SamsungTizenAdapter({
        fetchImpl: fakeFetch,
        webSocketFactory: (url) => {
          const sock = new MockWebSocket(url);
          sockets.push(sock);
          queueMicrotask(() => {
            sock.open();
            sock.receiveJson({
              event: 'ms.channel.connect',
              data: { token: '987654321' }
            });
          });
          return sock;
        },
        onToken: (host, token) => savedTokens.push({ host, token })
      });
      disposables.push(adapter);

      const ok = await adapter.connect('192.168.1.75');
      expect(ok).toBe(true);
      expect(sockets[0].url).toContain('wss://192.168.1.75:8002/api/v2/channels/samsung.remote.control');
      expect(sockets[0].url).toContain('name=U2NyZWVuTW90ZQ%3D%3D');
      expect(adapter.getToken()).toBe('987654321');
      expect(savedTokens).toEqual([{ host: '192.168.1.75', token: '987654321' }]);
      expect(adapter.getStatus().deviceName).toBe('[TV] Samsung QLED 65');

      expect(await adapter.sendKey('VOL_UP')).toBe(true);
      expect(await adapter.sendKey('BACK')).toBe(true);

      const sentPayloads = sockets[0].sent.map((raw) => JSON.parse(raw));
      expect(sentPayloads).toEqual([
        buildSamsungKeyPayload('VOL_UP'),
        buildSamsungKeyPayload('BACK')
      ]);
    });
  });

  describe('AndroidTvAdapter', () => {
    it('maps all SmartTvKeys to official Android KEYCODE_* values and encodes protobuf key inject frames', () => {
      for (const key of SMART_TV_KEYS) {
        expect(ANDROID_TV_KEY_MAP[key].keycodeName).toMatch(/^KEYCODE_/);
        expect(ANDROID_TV_KEY_MAP[key].keycodeNumber).toBeGreaterThan(0);
      }

      expect(ANDROID_TV_KEY_MAP.POWER.keycodeName).toBe('KEYCODE_POWER');
      expect(ANDROID_TV_KEY_MAP.VOL_UP.keycodeName).toBe('KEYCODE_VOLUME_UP');
      expect(ANDROID_TV_KEY_MAP.VOL_DOWN.keycodeName).toBe('KEYCODE_VOLUME_DOWN');
      expect(ANDROID_TV_KEY_MAP.MUTE.keycodeName).toBe('KEYCODE_VOLUME_MUTE');
      expect(ANDROID_TV_KEY_MAP.UP.keycodeName).toBe('KEYCODE_DPAD_UP');
      expect(ANDROID_TV_KEY_MAP.DOWN.keycodeName).toBe('KEYCODE_DPAD_DOWN');
      expect(ANDROID_TV_KEY_MAP.LEFT.keycodeName).toBe('KEYCODE_DPAD_LEFT');
      expect(ANDROID_TV_KEY_MAP.RIGHT.keycodeName).toBe('KEYCODE_DPAD_RIGHT');
      expect(ANDROID_TV_KEY_MAP.OK.keycodeName).toBe('KEYCODE_DPAD_CENTER');
      expect(ANDROID_TV_KEY_MAP.BACK.keycodeName).toBe('KEYCODE_BACK');
      expect(ANDROID_TV_KEY_MAP.HOME.keycodeName).toBe('KEYCODE_HOME');
      expect(ANDROID_TV_KEY_MAP.SOURCE.keycodeName).toBe('KEYCODE_TV_INPUT');
      expect(ANDROID_TV_KEY_MAP.PLAY_PAUSE.keycodeName).toBe('KEYCODE_MEDIA_PLAY_PAUSE');

      const frame = encodeAndroidTvKeyInjectFrame(23, 'SHORT');
      expect(Buffer.isBuffer(frame)).toBe(true);
      expect(frame.length).toBeGreaterThan(4);
      // Outer length prefix matches remaining payload length
      expect(frame[0]).toBe(frame.length - 1);
      // Field 10 wire type 2 (0x52) for remote_key_inject
      expect(frame[1]).toBe(0x52);
    });

    it('probes ports 6466/6467 safely and sends key commands over injected transport', async () => {
      const probedPorts: number[] = [];
      const sentCommands: AndroidTvKeyCommand[] = [];

      const transport: AndroidTvTransport = {
        connect: vi.fn(async (host, port) => host === '192.168.1.85' && port === ANDROID_TV_REMOTE_PORT),
        sendKeyCommand: vi.fn(async (cmd) => {
          sentCommands.push(cmd);
          return true;
        }),
        disconnect: vi.fn()
      };

      const adapter = new AndroidTvAdapter({
        portProbeImpl: async (_host, port) => {
          probedPorts.push(port);
          return port === ANDROID_TV_REMOTE_PORT || port === ANDROID_TV_PAIRING_PORT;
        },
        transport
      });
      disposables.push(adapter);

      const probe = await adapter.probeHost('192.168.1.85');
      expect(probe.reachable).toBe(true);
      expect(probe.remotePortOpen).toBe(true);
      expect(probe.pairingPortOpen).toBe(true);
      expect(probedPorts).toContain(6466);
      expect(probedPorts).toContain(6467);

      expect(await adapter.connect('192.168.1.85')).toBe(true);
      expect(await adapter.sendKey('OK')).toBe(true);
      expect(await adapter.sendKey('PLAY_PAUSE')).toBe(true);

      expect(sentCommands).toEqual([
        {
          key: 'OK',
          keycodeName: 'KEYCODE_DPAD_CENTER',
          keycodeNumber: 23,
          direction: 'SHORT'
        },
        {
          key: 'PLAY_PAUSE',
          keycodeName: 'KEYCODE_MEDIA_PLAY_PAUSE',
          keycodeNumber: 85,
          direction: 'SHORT'
        }
      ]);
    });
  });

  describe('SmartTvManager & VestelTvAdapter Orchestration', () => {
    it('discovers across all 4 brands, switches active TV, delegates sendKey/setVolume, and persists config', async () => {
      const configPath = path.join(
        os.tmpdir(),
        `smart-tvs-test-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.json`
      );
      tempFiles.push(configPath);

      const vestelSentUrls: string[] = [];
      const vestelCtrl = new VestelTvController({
        configFilePath: null,
        discoverImpl: async () => '192.168.1.30',
        fetchImpl: async (input) => {
          vestelSentUrls.push(String(input));
          return new Response('', { status: 200 });
        },
        delayImpl: async () => {}
      });
      const vestelAdapter = new VestelTvAdapter(vestelCtrl);

      const lgAdapter = new LgWebOsAdapter({
        discoverImpl: async () => [
          { brand: 'lg_webos', host: '192.168.1.60', name: 'LG OLED C3', port: 3000 },
          // Unsafe discovery result must be filtered out
          { brand: 'lg_webos', host: '8.8.8.8', name: 'Spoofed Public TV', port: 3000 }
        ],
        webSocketFactory: (url) => {
          const sock = new MockWebSocket(url);
          queueMicrotask(() => sock.open());
          sock.on('sent', (raw: string) => {
            const parsed = JSON.parse(raw) as { id: string; type: string };
            sock.receiveJson({
              id: parsed.id,
              type: parsed.type === 'register' ? 'registered' : 'response',
              payload: parsed.type === 'register' ? { 'client-key': 'lg-k' } : { returnValue: true }
            });
          });
          return sock;
        }
      });

      const samsungAdapter = new SamsungTizenAdapter({
        discoverImpl: async () => [
          { brand: 'samsung_tizen', host: '192.168.1.70', name: 'Samsung Frame', port: 8001 }
        ],
        fetchImpl: async () => new Response('', { status: 404 }),
        webSocketFactory: (url) => {
          const sock = new MockWebSocket(url);
          queueMicrotask(() => sock.open());
          return sock;
        }
      });

      const androidKeys: string[] = [];
      const androidAdapter = new AndroidTvAdapter({
        discoverImpl: async () => [
          { brand: 'android_tv', host: '192.168.1.80', name: 'Sony Bravia Google TV', port: 6466 }
        ],
        transport: {
          connect: async () => true,
          sendKeyCommand: async (cmd) => {
            androidKeys.push(cmd.keycodeName);
            return true;
          },
          disconnect: () => {}
        }
      });

      const manager = new SmartTvManager({
        configFilePath: configPath,
        adapters: {
          vestel: vestelAdapter,
          lg_webos: lgAdapter,
          samsung_tizen: samsungAdapter,
          android_tv: androidAdapter
        }
      });
      disposables.push(manager);

      // Multi-brand discovery combines all 4 brands & filters unsafe IPs
      const found = await manager.discoverAll();
      expect(found.map((d) => `${d.brand}:${d.host}`)).toEqual([
        'vestel:192.168.1.30',
        'lg_webos:192.168.1.60',
        'samsung_tizen:192.168.1.70',
        'android_tv:192.168.1.80'
      ]);

      // Switch to Vestel & send key
      expect((await manager.setActiveTv('vestel', '192.168.1.30')).ok).toBe(true);
      expect(manager.getActiveBrand()).toBe('vestel');
      expect(await manager.sendKey('OK')).toBe(true);
      expect(vestelSentUrls.some((u) => u.includes('192.168.1.30'))).toBe(true);

      // Switch to LG webOS & setVolume
      expect((await manager.setActiveTv('lg_webos', '192.168.1.60')).ok).toBe(true);
      expect(manager.getActiveBrand()).toBe('lg_webos');
      expect(await manager.setVolume(55)).toBe(true);
      expect(manager.getStatus().adapters.lg_webos.volume).toBe(55);

      // Switch to Samsung Tizen & sendKey
      expect((await manager.setActiveTv('samsung_tizen', '192.168.1.70')).ok).toBe(true);
      expect(await manager.sendKey('HOME')).toBe(true);
      // Samsung does not implement absolute setVolume
      expect(await manager.setVolume(30)).toBe(false);

      // Switch to Android TV & sendKey
      expect((await manager.setActiveTv('android_tv', '192.168.1.80')).ok).toBe(true);
      expect(await manager.sendKey('SOURCE')).toBe(true);
      expect(androidKeys).toEqual(['KEYCODE_TV_INPUT']);

      // Reload persisted config in a new SmartTvManager instance
      const reloaded = new SmartTvManager({ configFilePath: configPath });
      disposables.push(reloaded);
      expect(reloaded.getActiveBrand()).toBe('android_tv');
      expect(reloaded.getSavedDevice('vestel')?.host).toBe('192.168.1.30');
      expect(reloaded.getSavedDevice('lg_webos')?.host).toBe('192.168.1.60');
      expect(reloaded.getSavedDevice('samsung_tizen')?.host).toBe('192.168.1.70');
      expect(reloaded.getSavedDevice('android_tv')?.host).toBe('192.168.1.80');
      expect(reloaded.getStatus().activeHost).toBe('192.168.1.80');
    });
  });
});
