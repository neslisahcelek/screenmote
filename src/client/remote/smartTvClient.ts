import type { Locale } from '../../shared/i18n.js';
import type { NavigationDirection, VestelKeyName } from '../../shared/types.js';

export type SmartTvBrand = 'vestel' | 'lg_webos' | 'samsung_tizen' | 'android_tv';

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

export interface SmartTvManagerStatus {
  activeBrand: SmartTvBrand | null;
  activeHost: string | null;
  connected: boolean;
  discoveredDevices: DiscoveredTvDevice[];
  adapters: Record<SmartTvBrand, SmartTvAdapterStatus>;
}

export interface SmartTvBrandOption {
  brand: SmartTvBrand;
  label: string;
  shortLabel: string;
  defaultPort: number;
  supportsAbsoluteVolume: boolean;
  pairingHint: Record<Locale, string>;
}

export const SMART_TV_BRAND_OPTIONS: readonly SmartTvBrandOption[] = [
  {
    brand: 'lg_webos',
    label: 'LG webOS',
    shortLabel: 'LG',
    defaultPort: 3000,
    supportsAbsoluteVolume: true,
    pairingHint: {
      en: 'Accept the pairing prompt shown on your LG TV screen when connecting.',
      tr: 'Bağlanırken LG TV ekranında beliren eşleştirme onayını kabul edin.'
    }
  },
  {
    brand: 'samsung_tizen',
    label: 'Samsung Tizen',
    shortLabel: 'Samsung',
    defaultPort: 8001,
    supportsAbsoluteVolume: false,
    pairingHint: {
      en: 'Allow ScreenMote on your Samsung TV prompt (supports 2016+ Tizen over LAN).',
      tr: 'Samsung TV ekranındaki izin uyarısında ScreenMote bağlantısına izin verin.'
    }
  },
  {
    brand: 'android_tv',
    label: 'Android TV',
    shortLabel: 'Android',
    defaultPort: 6466,
    supportsAbsoluteVolume: false,
    pairingHint: {
      en: 'Keep Android TV / Google TV on the same Wi-Fi (uses Remote Service ports 6466/6467).',
      tr: 'Android TV / Google TV aynı Wi-Fi ağında olmalıdır (6466/6467 portları).'
    }
  },
  {
    brand: 'vestel',
    label: 'Vestel',
    shortLabel: 'Vestel',
    defaultPort: 56789,
    supportsAbsoluteVolume: true,
    pairingHint: {
      en: 'TV: Settings → System → More → Virtual Remote: On.',
      tr: 'TV: Ayarlar → Sistem → Daha Fazla → Sanal Kumanda: Açık.'
    }
  }
] as const;

export interface SmartTvCopy {
  brandSelectorAria: string;
  discoverBtn: string;
  discoveringBtn: string;
  settingsAria: string;
  powerLabel: string;
  powerConfirmLabel: string;
  powerConfirmToast: string;
  powerSentToast: string;
  keepAwakeOn: string;
  keepAwakeOff: string;
  keepAwakeTitle: string;
  keepAwakeEnabledToast: string;
  keepAwakeDisabledToast: string;
  dismissErrorAria: string;
  settingsTitle: string;
  scanNetworkBtn: string;
  ipLabel: string;
  ipPlaceholder: string;
  ipValidationError: string;
  connectBtn: string;
  connectingBtn: string;
  saveBtn: string;
  connectedToast: string;
  connectFailedFallback: string;
  discoveredHeading: string;
  noDiscoveredToast: string;
  discoveredCountToast: string;
  pairingRequiredTag: string;
  protocolLabel: string;
  protocolAuto: string;
  keepAwakeIntervalLabel: string;
  minutesSuffix: string;
  lastSignalLabel: string;
  dismissSleepRightOk: string;
  dismissSleepExitToast: string;
  dismissSleepRightOkToast: string;
  volumeCardAria: string;
  tvVolumeLabel: string;
  pcVolumeLabel: string;
  tvVolumeDownAria: string;
  tvVolumeUpAria: string;
  tvMuteAria: string;
  tvUnmuteAria: string;
  pcMuteAria: string;
  pcUnmuteAria: string;
  mutedLabel: string;
  keyBasedVolumeHint: string;
  sourceLabel: string;
  playLabel: string;
  dismissAlertLabel: string;
  menuLabel: string;
  homeLabel: string;
  backLabel: string;
  exitLabel: string;
  dpadTargetAria: string;
  upAria: string;
  downAria: string;
  leftAria: string;
  rightAria: string;
  okAria: string;
  infoLabel: string;
  channelsLabel: string;
  prevChannelAria: string;
  nextChannelAria: string;
  addChannelBtn: string;
  channelNamePlaceholder: string;
  channelNoPlaceholder: string;
  channelAddError: string;
  channelDigitsPlaceholder: string;
  channelDigitsError: string;
  goBtn: string;
  deleteChannelAria: string;
  activeTabHeading: string;
  liveBadge: string;
  saveProgressBtn: string;
  progressSavedToast: string;
  statusSearching: string;
  statusDisconnected: string;
  statusConnectedSuffix: string;
  statusSavedSuffix: string;
  commandFailedFallback: string;
}

const SMART_TV_COPY: Record<Locale, SmartTvCopy> = {
  en: {
    brandSelectorAria: 'Smart TV brand',
    discoverBtn: 'Discover TVs',
    discoveringBtn: 'Scanning…',
    settingsAria: 'Smart TV connection settings',
    powerLabel: 'TV Power',
    powerConfirmLabel: 'Confirm power off',
    powerConfirmToast: 'Tap power again to turn off the TV',
    powerSentToast: 'Power command sent',
    keepAwakeOn: 'Awake',
    keepAwakeOff: 'Keep Awake',
    keepAwakeTitle: 'Prevent automatic TV sleep timer',
    keepAwakeEnabledToast: 'Keep-awake enabled',
    keepAwakeDisabledToast: 'Keep-awake disabled',
    dismissErrorAria: 'Dismiss error',
    settingsTitle: '{brand} Connection',
    scanNetworkBtn: 'Scan Wi-Fi',
    ipLabel: 'TV IP Address (.local or LAN)',
    ipPlaceholder: 'e.g. 192.168.1.50 or tv.local',
    ipValidationError: 'Enter a private LAN IPv4 (192.168.x.x, 10.x.x.x, 172.16–31.x.x) or .local hostname.',
    connectBtn: 'Connect',
    connectingBtn: 'Connecting…',
    saveBtn: 'Save',
    connectedToast: 'Connected to {brand} ({host})',
    connectFailedFallback: 'Could not connect to {brand} at {host}.',
    discoveredHeading: 'Discovered TVs',
    noDiscoveredToast: 'No compatible Smart TVs found on local Wi-Fi.',
    discoveredCountToast: 'Found {count} Smart TV(s)',
    pairingRequiredTag: 'Pair on TV',
    protocolLabel: 'Protocol',
    protocolAuto: 'Auto',
    keepAwakeIntervalLabel: 'Keep Awake',
    minutesSuffix: 'min',
    lastSignalLabel: 'Last signal',
    dismissSleepRightOk: 'Right + OK (No)',
    dismissSleepExitToast: 'Dismiss alert sent',
    dismissSleepRightOkToast: 'Right + OK sent',
    volumeCardAria: 'Volume controls',
    tvVolumeLabel: 'TV Volume',
    pcVolumeLabel: 'PC Volume',
    tvVolumeDownAria: 'Decrease TV volume',
    tvVolumeUpAria: 'Increase TV volume',
    tvMuteAria: 'Mute TV',
    tvUnmuteAria: 'Unmute TV',
    pcMuteAria: 'Mute PC',
    pcUnmuteAria: 'Unmute PC',
    mutedLabel: 'Muted',
    keyBasedVolumeHint: 'Step volume with − / + keys for {brand}.',
    sourceLabel: 'Source',
    playLabel: 'Play',
    dismissAlertLabel: 'No Sleep',
    menuLabel: 'Menu',
    homeLabel: 'Home',
    backLabel: 'Back',
    exitLabel: 'Exit',
    dpadTargetAria: 'D-Pad target',
    upAria: 'Up',
    downAria: 'Down',
    leftAria: 'Left',
    rightAria: 'Right',
    okAria: 'Select (OK)',
    infoLabel: 'Info',
    channelsLabel: 'Channels',
    prevChannelAria: 'Previous channel',
    nextChannelAria: 'Next channel',
    addChannelBtn: 'Add',
    channelNamePlaceholder: 'Channel name',
    channelNoPlaceholder: 'No.',
    channelAddError: 'Enter a channel name and number (1–9999).',
    channelDigitsPlaceholder: 'Channel no. (e.g. 24)',
    channelDigitsError: 'Enter a valid channel number (1–9999).',
    goBtn: 'Go',
    deleteChannelAria: 'Delete {name}',
    activeTabHeading: 'Active Show on TV',
    liveBadge: 'Live',
    saveProgressBtn: 'Save Episode Progress',
    progressSavedToast: 'Progress saved!',
    statusSearching: 'Scanning Wi-Fi…',
    statusDisconnected: 'Not connected',
    statusConnectedSuffix: 'connected',
    statusSavedSuffix: 'ready',
    commandFailedFallback: 'Command could not be sent. Check TV connection.'
  },
  tr: {
    brandSelectorAria: 'Akıllı TV markası',
    discoverBtn: 'TV Ara',
    discoveringBtn: 'Taranıyor…',
    settingsAria: 'Akıllı TV bağlantı ayarları',
    powerLabel: 'TV Kapat',
    powerConfirmLabel: 'Kapatmayı onayla',
    powerConfirmToast: 'TV kapatmak için güç tuşuna tekrar dokunun',
    powerSentToast: 'Güç komutu gönderildi',
    keepAwakeOn: 'Uyanık',
    keepAwakeOff: 'Uyku Önle',
    keepAwakeTitle: 'Otomatik Uyku Önleyici (Keep-Awake)',
    keepAwakeEnabledToast: 'Uyku Önleyici Açık',
    keepAwakeDisabledToast: 'Uyku Önleyici Kapalı',
    dismissErrorAria: 'Hatayı kapat',
    settingsTitle: '{brand} Ağ Ayarları',
    scanNetworkBtn: 'Ağda Tara',
    ipLabel: 'TV IP Adresi (.local veya yerel ağ)',
    ipPlaceholder: 'örn. 192.168.1.50 veya tv.local',
    ipValidationError: 'Geçerli bir yerel ağ IPv4 adresi (192.168.x.x, 10.x.x.x, 172.16–31.x.x) veya .local adı girin.',
    connectBtn: 'Bağlan',
    connectingBtn: 'Bağlanıyor…',
    saveBtn: 'Kaydet',
    connectedToast: '{brand} bağlandı ({host})',
    connectFailedFallback: '{brand} ({host}) bağlantısı kurulamadı.',
    discoveredHeading: 'Bulunan TV’ler',
    noDiscoveredToast: 'Yerel Wi-Fi ağında uyumlu Akıllı TV bulunamadı.',
    discoveredCountToast: '{count} Akıllı TV bulundu',
    pairingRequiredTag: 'TV onayı',
    protocolLabel: 'Protokol',
    protocolAuto: 'Otomatik',
    keepAwakeIntervalLabel: 'Uyku Önleme',
    minutesSuffix: 'dk',
    lastSignalLabel: 'Son sinyal',
    dismissSleepRightOk: 'Sağ+OK ile Hayır',
    dismissSleepExitToast: 'TV uyarısı kapatıldı (Hayır)',
    dismissSleepRightOkToast: 'Sağ + OK gönderildi',
    volumeCardAria: 'Ses Kontrolleri',
    tvVolumeLabel: 'TV Ses',
    pcVolumeLabel: 'PC Ses',
    tvVolumeDownAria: 'TV Ses Azalt',
    tvVolumeUpAria: 'TV Ses Artır',
    tvMuteAria: 'TV Sessize Al',
    tvUnmuteAria: 'TV Sesi Aç',
    pcMuteAria: 'PC Sessize Al',
    pcUnmuteAria: 'PC Sesi Aç',
    mutedLabel: 'Sessiz',
    keyBasedVolumeHint: '{brand} için ses − / + tuşlarıyla kademeli kontrol edilir.',
    sourceLabel: 'Kaynak',
    playLabel: 'Oynat',
    dismissAlertLabel: 'Uyarı Kapat',
    menuLabel: 'Menü',
    homeLabel: 'Ana Ekran',
    backLabel: 'Geri',
    exitLabel: 'Çıkış',
    dpadTargetAria: 'Yönlendirme Hedefi',
    upAria: 'Yukarı',
    downAria: 'Aşağı',
    leftAria: 'Sol',
    rightAria: 'Sağ',
    okAria: 'Seç (OK)',
    infoLabel: 'Bilgi',
    channelsLabel: 'Kanallar',
    prevChannelAria: 'Önceki Kanal',
    nextChannelAria: 'Sonraki Kanal',
    addChannelBtn: 'Ekle',
    channelNamePlaceholder: 'Kanal adı (örn. TRT 1)',
    channelNoPlaceholder: 'No',
    channelAddError: 'Kanal adı ve no (1–9999) girin.',
    channelDigitsPlaceholder: 'Kanal no (örn. 24)',
    channelDigitsError: 'Geçerli kanal no girin (1–9999).',
    goBtn: 'Git',
    deleteChannelAria: '{name} kanalını sil',
    activeTabHeading: "TV'de Açık Dizi",
    liveBadge: 'Canlı',
    saveProgressBtn: 'Kaldığım Yeri Kaydet',
    progressSavedToast: 'Kaldığın yer kaydedildi!',
    statusSearching: 'TV aranıyor…',
    statusDisconnected: 'TV bağlı değil',
    statusConnectedSuffix: 'bağlı',
    statusSavedSuffix: 'hazır',
    commandFailedFallback: 'Komut gönderilemedi. TV bağlantısını kontrol edin.'
  }
};

export function getSmartTvCopy(locale: Locale): SmartTvCopy {
  return SMART_TV_COPY[locale] ?? SMART_TV_COPY.en;
}

export function getBrandMeta(brand: SmartTvBrand): SmartTvBrandOption {
  return SMART_TV_BRAND_OPTIONS.find((item) => item.brand === brand) ?? SMART_TV_BRAND_OPTIONS[3];
}

export function supportsAbsoluteVolume(brand: SmartTvBrand): boolean {
  return getBrandMeta(brand).supportsAbsoluteVolume;
}

export function mapNavigationToSmartTvKey(direction: NavigationDirection): SmartTvKey {
  switch (direction) {
    case 'UP':
      return 'UP';
    case 'DOWN':
      return 'DOWN';
    case 'LEFT':
      return 'LEFT';
    case 'RIGHT':
      return 'RIGHT';
    case 'SELECT':
      return 'OK';
  }
}

const VESTEL_TO_SMART_TV_KEY: Partial<Record<VestelKeyName, SmartTvKey>> = {
  POWER: 'POWER',
  OK: 'OK',
  UP: 'UP',
  DOWN: 'DOWN',
  LEFT: 'LEFT',
  RIGHT: 'RIGHT',
  BACK: 'BACK',
  EXIT: 'BACK',
  MENU: 'MENU',
  SOURCE: 'SOURCE',
  CH_UP: 'CH_UP',
  CH_DOWN: 'CH_DOWN',
  VOL_UP: 'VOL_UP',
  VOL_DOWN: 'VOL_DOWN',
  MUTE: 'MUTE'
};

export function mapVestelKeyToSmartTvKey(key: VestelKeyName): SmartTvKey | null {
  return VESTEL_TO_SMART_TV_KEY[key] ?? null;
}

export function isValidLanTvHost(rawHost: string | null | undefined): boolean {
  if (typeof rawHost !== 'string') return false;
  const host = rawHost.trim().toLowerCase();
  if (!host || host.length > 253) return false;
  if (host.includes('://') || host.includes('/') || /\s/.test(host)) return false;

  // Reject loopback / link-local / metadata explicitly
  if (host === 'localhost' || host === '::1' || host === '0.0.0.0') return false;

  // RFC1918 IPv4 check
  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const octets = ipv4Match.slice(1).map((part) => Number(part));
    if (octets.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return false;
    const [a, b] = octets;
    if (a === 10) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    return false;
  }

  // mDNS .local hostname check (strict DNS label characters)
  if (/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*\.local$/.test(host)) {
    return true;
  }

  return false;
}

export function formatTvStatusLabel(
  params: {
    brand: SmartTvBrand;
    host: string | null;
    connected: boolean;
    discovering: boolean;
  },
  locale: Locale
): string {
  const copy = getSmartTvCopy(locale);
  const meta = getBrandMeta(params.brand);
  if (params.discovering) return copy.statusSearching;
  if (!params.host) return `${meta.shortLabel} · ${copy.statusDisconnected}`;
  return `${meta.shortLabel} ${params.host}`;
}

export interface SmartTvApiResult<T = unknown> {
  ok: boolean;
  status?: SmartTvManagerStatus;
  devices?: DiscoveredTvDevice[];
  error?: string;
  data?: T;
}

async function parseJsonSafe(res: Response): Promise<Record<string, unknown> | null> {
  try {
    const json = await res.json();
    return json && typeof json === 'object' ? (json as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export async function fetchSmartTvStatus(
  fetchImpl: typeof fetch = fetch
): Promise<SmartTvApiResult> {
  try {
    const res = await fetchImpl('/api/smart-tv', { method: 'GET' });
    const body = await parseJsonSafe(res);
    return {
      ok: res.ok && Boolean(body?.ok),
      status: body?.status as SmartTvManagerStatus | undefined,
      error: typeof body?.error === 'string' ? body.error : undefined
    };
  } catch {
    return { ok: false, error: 'Network error while reading Smart TV status.' };
  }
}

export async function discoverSmartTvDevices(
  fetchImpl: typeof fetch = fetch
): Promise<SmartTvApiResult> {
  try {
    const res = await fetchImpl('/api/smart-tv/discover', { method: 'POST' });
    const body = await parseJsonSafe(res);
    return {
      ok: res.ok && Boolean(body?.ok),
      devices: Array.isArray(body?.devices) ? (body.devices as DiscoveredTvDevice[]) : [],
      status: body?.status as SmartTvManagerStatus | undefined,
      error: typeof body?.error === 'string' ? body.error : undefined
    };
  } catch {
    return { ok: false, devices: [], error: 'Network error while scanning local Wi-Fi.' };
  }
}

export async function connectSmartTv(
  brand: SmartTvBrand,
  host: string,
  fetchImpl: typeof fetch = fetch
): Promise<SmartTvApiResult> {
  try {
    const res = await fetchImpl('/api/smart-tv/connect', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ brand, host: host.trim() })
    });
    const body = await parseJsonSafe(res);
    return {
      ok: res.ok && Boolean(body?.ok),
      status: body?.status as SmartTvManagerStatus | undefined,
      error: typeof body?.error === 'string' ? body.error : undefined
    };
  } catch {
    return { ok: false, error: 'Network error while connecting to Smart TV.' };
  }
}

export async function sendSmartTvKey(
  key: SmartTvKey,
  fetchImpl: typeof fetch = fetch
): Promise<SmartTvApiResult> {
  try {
    const res = await fetchImpl('/api/smart-tv/key', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key })
    });
    const body = await parseJsonSafe(res);
    return {
      ok: res.ok && Boolean(body?.ok),
      status: body?.status as SmartTvManagerStatus | undefined,
      error: typeof body?.error === 'string' ? body.error : undefined
    };
  } catch {
    return { ok: false, error: 'Network error while sending Smart TV key.' };
  }
}

export async function setSmartTvVolume(
  volume: number,
  fetchImpl: typeof fetch = fetch
): Promise<SmartTvApiResult> {
  const clamped = Math.max(0, Math.min(100, Math.round(Number.isFinite(volume) ? volume : 0)));
  try {
    const res = await fetchImpl('/api/smart-tv/volume', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ volume: clamped })
    });
    const body = await parseJsonSafe(res);
    return {
      ok: res.ok && Boolean(body?.ok),
      status: body?.status as SmartTvManagerStatus | undefined,
      error: typeof body?.error === 'string' ? body.error : undefined
    };
  } catch {
    return { ok: false, error: 'Network error while setting Smart TV volume.' };
  }
}
