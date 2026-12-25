import type { PlayerStatus, TVSectionId } from './types.js';

export type Locale = 'en' | 'tr';

export const DEFAULT_LOCALE: Locale = 'en';
export const LOCALE_STORAGE_KEY = 'screenmote_locale';

export const TRANSLATIONS = {
  en: {
    brandName: 'ScreenMote',
    tvReady: 'Ready',
    tvConnecting: 'Connecting...',
    tvRemotesConnected: '{count} Remote Connected',
    tvReturnToPlayer: 'Return to Player',
    tvDone: 'Done',
    tvEdit: 'Customize',
    tvConnectPhone: 'Connect Phone',
    tvSwitchToLight: 'Switch to light theme',
    tvSwitchToDark: 'Switch to dark theme',
    tvLightTheme: 'Light Theme',
    tvDarkTheme: 'Dark Theme',
    tvFullscreen: 'Fullscreen',
    tvEditTitle: 'Customize Screen Layout',
    tvEditDesc: 'Drag or reorder cards, hide what you do not need, or add your own web apps.',
    tvAddNew: '+ Add Shortcut',
    tvResetLayout: 'Reset Default',
    tvHidden: 'Hidden',
    tvShow: 'Show',
    tvHideSection: 'Hide Section',
    tvMoveUp: 'Up',
    tvMoveDown: 'Down',
    tvEmptySection: 'No visible items in this section yet.',
    tvShowHidden: 'Show Hidden ({count})',
    tvAddDialogTitle: 'Add Custom Shortcut',
    tvCategoryLabel: 'Section / Category',
    tvCategoryBookmark: 'Continue Watching (Show)',
    tvCategoryPlatform: 'Streaming Platforms',
    tvCategoryCustom: 'Custom Web Apps',
    tvNameLabel: 'Name',
    tvNamePlaceholder: 'e.g. Severance, Hulu, Vimeo...',
    tvUrlLabel: 'Web Address (https://)',
    tvSubtitleLabel: 'Season / Episode (Optional)',
    tvSubtitlePlaceholder: 'e.g. S2 • E4',
    tvColorLabel: 'Accent Color',
    tvCancel: 'Cancel',
    tvAdd: 'Add',
    tvQrTitle: 'Phone Remote',
    tvQrDesc: 'Scan this QR code with your phone camera to open the ScreenMote remote:',
    tvClose: 'Close',
    tvPopupBlocked: 'needs pop-up permission to open in a new tab.',
    tvOpenNow: 'Open Now',
    remoteTitle: 'ScreenMote',
    remoteTvOnline: '• TV Online ({count})',
    remoteTvOffline: '• TV Offline',
    remoteConnected: 'Connected',
    remoteConnect: 'Connect',
    remoteLaunchTv: 'Launch TV',
    remoteLaunchTvOpening: 'Opening ScreenMote TV on your computer...',
    remoteTvNotConnected: 'TV screen is not open',
    remotePlay: 'Play',
    remotePause: 'Pause',
    remoteTab: 'Open Tab',
    remoteRemove: 'Remove',
    remoteEmbedRestricted: 'Embedded Playback Restricted:',
    remoteEmbedFallback: 'This video cannot be played inside an embedded player.',
    remoteOpenInYoutubeTab: 'Open Video in TV YouTube Tab',
    remoteSearchPlaceholder: 'Search YouTube or paste a link (opens instantly)...',
    remoteSearchBtn: 'Search',
    remoteOpen: 'Open',
    remoteDirectLinkDetected: 'Direct YouTube link detected ({id})',
    remoteOpenSearchOnTv: 'Open "{query}" Search on TV YouTube',
    remoteOpenResultsOnTv: 'Open Search Results on TV Browser',
    remoteSearchingYoutube: 'Searching YouTube...',
    remoteTabMouse: 'Trackpad',
    remoteTabYoutube: 'YouTube',
    remoteTabMedia: 'Media',
    remoteTabControls: 'Remote',
    statusIdle: 'Idle',
    statusLoading: 'Loading...',
    statusPlaying: 'Playing',
    statusPaused: 'Paused',
    statusBuffering: 'Buffering...',
    statusEnded: 'Ended',
    statusError: 'Playback Error',
    sectionWatchLater: 'Watch Later',
    sectionBookmark: 'Continue Watching',
    sectionPlatform: 'Streaming Platforms',
    sectionCustomSites: 'Custom Web Apps',
    langSwitchLabel: 'Switch language to Turkish'
  },
  tr: {
    brandName: 'ScreenMote',
    tvReady: 'Hazır',
    tvConnecting: 'Bağlanıyor...',
    tvRemotesConnected: '{count} Kumanda Bağlı',
    tvReturnToPlayer: 'Oynatıcıya Dön',
    tvDone: 'Bitti',
    tvEdit: 'Düzenle',
    tvConnectPhone: 'Kumanda Bağla',
    tvSwitchToLight: 'Açık temaya geç',
    tvSwitchToDark: 'Koyu temaya geç',
    tvLightTheme: 'Açık Tema',
    tvDarkTheme: 'Koyu Tema',
    tvFullscreen: 'Tam Ekran',
    tvEditTitle: 'Ekran Düzenini Özelleştir',
    tvEditDesc: 'Kartları sürükleyerek sıralayın, istemediklerinizi gizleyin veya kendi sitelerinizi ekleyin.',
    tvAddNew: '+ Yeni Ekle',
    tvResetLayout: 'Varsayılana Sıfırla',
    tvHidden: 'Gizli',
    tvShow: 'Göster',
    tvHideSection: 'Sekmeyi Gizle',
    tvMoveUp: 'Yukarı',
    tvMoveDown: 'Aşağı',
    tvEmptySection: 'Bu bölümde henüz görünür öğe yok.',
    tvShowHidden: 'Gizlenenleri Göster ({count})',
    tvAddDialogTitle: 'Yeni Kısayol Ekle',
    tvCategoryLabel: 'Bölüm / Kategori',
    tvCategoryBookmark: 'İzlemeye Devam Et (Dizi)',
    tvCategoryPlatform: 'Platformlar',
    tvCategoryCustom: 'Özel Web Uygulamaları',
    tvNameLabel: 'Adı',
    tvNamePlaceholder: 'Örn: Severance, BluTV, Tabii...',
    tvUrlLabel: 'Web Adresi (https://)',
    tvSubtitleLabel: 'Sezon / Bölüm Bilgisi (İsteğe bağlı)',
    tvSubtitlePlaceholder: 'Örn: S2 • E4',
    tvColorLabel: 'Renk',
    tvCancel: 'İptal',
    tvAdd: 'Ekle',
    tvQrTitle: 'Telefon Kumandası',
    tvQrDesc: 'Telefonunuzun kamerasıyla QR kodu okutarak ScreenMote kumandasını açın:',
    tvClose: 'Kapat',
    tvPopupBlocked: 'için yeni sekme izni gerekiyor.',
    tvOpenNow: 'Şimdi Aç',
    remoteTitle: 'ScreenMote',
    remoteTvOnline: '• TV Açık ({count})',
    remoteTvOffline: '• TV Kapalı',
    remoteConnected: 'Bağlı',
    remoteConnect: 'Bağlan',
    remoteLaunchTv: "TV'yi Aç",
    remoteLaunchTvOpening: 'Bilgisayarda ScreenMote TV açılıyor...',
    remoteTvNotConnected: 'TV bağlı değil',
    remotePlay: 'Oynat',
    remotePause: 'Duraklat',
    remoteTab: 'Sekme',
    remoteRemove: 'Kaldır',
    remoteEmbedRestricted: 'Gömülü Oynatma Kısıtlı:',
    remoteEmbedFallback: 'Bu video uygulama içinde oynatılamıyor.',
    remoteOpenInYoutubeTab: "Videoyu TV'de YouTube Sekmesinde Aç",
    remoteSearchPlaceholder: "YouTube'da ara veya link yapıştır (anında açılır)...",
    remoteSearchBtn: 'Ara',
    remoteOpen: 'Aç',
    remoteDirectLinkDetected: 'Doğrudan YouTube bağlantısı algılandı ({id})',
    remoteOpenSearchOnTv: '"{query}" Aramasını TV YouTube Sekmesinde Aç',
    remoteOpenResultsOnTv: 'Arama Sonuçlarını TV Tarayıcısında Aç',
    remoteSearchingYoutube: 'YouTube videoları aranıyor...',
    remoteTabMouse: 'Mouse',
    remoteTabYoutube: 'YouTube',
    remoteTabMedia: 'Medya',
    remoteTabControls: 'Kumanda',
    statusIdle: 'Boşta',
    statusLoading: 'Yükleniyor...',
    statusPlaying: 'Oynatılıyor',
    statusPaused: 'Duraklatıldı',
    statusBuffering: 'Ara Belleğe Alınıyor...',
    statusEnded: 'Bitti',
    statusError: 'Oynatma Hatası',
    sectionWatchLater: 'Daha Sonra İzle',
    sectionBookmark: 'İzlemeye Devam Et',
    sectionPlatform: 'Platformlar',
    sectionCustomSites: 'Özel Web Uygulamaları',
    langSwitchLabel: 'Dili İngilizce yap'
  }
} as const;

export type TranslationKey = keyof typeof TRANSLATIONS.en;

export function normalizeLocale(raw: string | null | undefined): Locale {
  if (typeof raw === 'string' && raw.trim().toLowerCase().startsWith('tr')) {
    return 'tr';
  }
  return 'en';
}

export function translate(
  locale: Locale,
  key: TranslationKey,
  params?: Record<string, string | number>
): string {
  const dict = TRANSLATIONS[locale] ?? TRANSLATIONS[DEFAULT_LOCALE];
  let value: string = dict[key] ?? TRANSLATIONS.en[key];
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      value = value.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
    }
  }
  return value;
}

export function getLocalizedSectionTitle(
  locale: Locale,
  sectionId: TVSectionId,
  fallbackTitle: string
): string {
  switch (sectionId) {
    case 'watch_later':
      return translate(locale, 'sectionWatchLater');
    case 'bookmark':
      return translate(locale, 'sectionBookmark');
    case 'platform':
      return translate(locale, 'sectionPlatform');
    case 'dizi_site':
      return translate(locale, 'sectionCustomSites');
    default:
      return fallbackTitle;
  }
}

export function getLocalizedPlayerStatus(locale: Locale, status: PlayerStatus): string {
  switch (status) {
    case 'idle':
      return translate(locale, 'statusIdle');
    case 'loading':
      return translate(locale, 'statusLoading');
    case 'playing':
      return translate(locale, 'statusPlaying');
    case 'paused':
      return translate(locale, 'statusPaused');
    case 'buffering':
      return translate(locale, 'statusBuffering');
    case 'ended':
      return translate(locale, 'statusEnded');
    case 'error':
      return translate(locale, 'statusError');
    default:
      return status;
  }
}
