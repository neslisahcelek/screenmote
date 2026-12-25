import type { ShortcutItem, TVSectionConfig } from './types.js';
import { PLATFORM_ICON_DATA_URLS } from './platformIcons.js';

export const DEFAULT_TV_SECTIONS: TVSectionConfig[] = [
  {
    id: 'watch_later',
    title: 'Watch Later',
    hint: 'YouTube',
    hidden: false
  },
  {
    id: 'bookmark',
    title: 'Continue Watching',
    hint: '',
    hidden: false
  },
  {
    id: 'platform',
    title: 'Streaming Platforms',
    hint: '',
    hidden: false
  },
  {
    id: 'dizi_site',
    title: 'Custom Web Apps',
    hint: '',
    hidden: false
  }
];

export const DEFAULT_SHORTCUTS: ShortcutItem[] = [
  {
    id: 'youtube',
    name: 'YouTube',
    subtitle: '',
    url: 'https://www.youtube.com',
    category: 'platform',
    color: '#e11d48',
    badge: '▶',
    imageUrl: PLATFORM_ICON_DATA_URLS.youtube
  },
  {
    id: 'netflix',
    name: 'Netflix',
    subtitle: '',
    url: 'https://www.netflix.com/browse',
    category: 'platform',
    color: '#dc2626',
    badge: 'N',
    imageUrl: PLATFORM_ICON_DATA_URLS.netflix
  },
  {
    id: 'primevideo',
    name: 'Prime Video',
    subtitle: '',
    url: 'https://www.primevideo.com',
    category: 'platform',
    color: '#0284c7',
    badge: 'PV',
    imageUrl: PLATFORM_ICON_DATA_URLS.primevideo
  },
  {
    id: 'disneyplus',
    name: 'Disney+',
    subtitle: '',
    url: 'https://www.disneyplus.com',
    category: 'platform',
    color: '#1d4ed8',
    badge: 'D+'
  },
  {
    id: 'appletv',
    name: 'Apple TV+',
    subtitle: '',
    url: 'https://tv.apple.com',
    category: 'platform',
    color: '#475569',
    badge: 'TV+',
    imageUrl: PLATFORM_ICON_DATA_URLS.appletv
  },
  {
    id: 'hbomax',
    name: 'Max',
    subtitle: '',
    url: 'https://www.max.com',
    category: 'platform',
    color: '#4f46e5',
    badge: 'MAX',
    imageUrl: PLATFORM_ICON_DATA_URLS.hbomax
  },
  {
    id: 'twitch',
    name: 'Twitch',
    subtitle: '',
    url: 'https://www.twitch.tv',
    category: 'platform',
    color: '#7c3aed',
    badge: 'TW'
  },
  {
    id: 'spotify',
    name: 'Spotify',
    subtitle: '',
    url: 'https://open.spotify.com',
    category: 'platform',
    color: '#16a34a',
    badge: 'SP'
  },
  {
    id: 'plex',
    name: 'Plex',
    subtitle: '',
    url: 'https://app.plex.tv',
    category: 'platform',
    color: '#d97706',
    badge: 'PLX'
  },
  {
    id: 'crunchyroll',
    name: 'Crunchyroll',
    subtitle: '',
    url: 'https://www.crunchyroll.com',
    category: 'platform',
    color: '#ea580c',
    badge: 'CR'
  }
];

export const SERIES_ARTWORK_BY_KEY: Record<
  string,
  {
    cleanTitle: string;
    imageUrl: string;
  }
> = {
  seinfeld: {
    cleanTitle: 'Seinfeld',
    imageUrl: 'https://static.tvmaze.com/uploads/images/original_untouched/219/549578.jpg'
  },
  themarvelousmrsmaisel: {
    cleanTitle: 'The Marvelous Mrs. Maisel',
    imageUrl: 'https://static.tvmaze.com/uploads/images/original_untouched/215/539234.jpg'
  },
  theoffice: {
    cleanTitle: 'The Office',
    imageUrl: 'https://static.tvmaze.com/uploads/images/original_untouched/220/550710.jpg'
  },
  thewhitelotus: {
    cleanTitle: 'The White Lotus',
    imageUrl: 'https://static.tvmaze.com/uploads/images/original_untouched/334/835010.jpg'
  },
  friends: {
    cleanTitle: 'Friends',
    imageUrl: 'https://static.tvmaze.com/uploads/images/original_untouched/219/548045.jpg'
  },
  vikings: {
    cleanTitle: 'Vikings',
    imageUrl: 'https://static.tvmaze.com/uploads/images/original_untouched/93/233095.jpg'
  },
  howimetyourmother: {
    cleanTitle: 'How I Met Your Mother',
    imageUrl: 'https://static.tvmaze.com/uploads/images/original_untouched/219/549159.jpg'
  },
  thegreat: {
    cleanTitle: 'The Great',
    imageUrl: 'https://static.tvmaze.com/uploads/images/original_untouched/248/622002.jpg'
  },
  deathnote: {
    cleanTitle: 'Death Note',
    imageUrl: 'https://static.tvmaze.com/uploads/images/original_untouched/568/1420650.jpg'
  }
};

/**
 * Commercial edition intentionally starts with an empty watch-progress list.
 * Users add their own shows via the browser extension, bookmarks import, or manual shortcuts.
 */
export const FALLBACK_DIZI_BOOKMARKS: ShortcutItem[] = [];

/**
 * Validates that a URL is strictly a safe https:// web URL with a valid hostname.
 * Prevents javascript:, data:, file:, or arbitrary local scheme execution.
 */
export function isSafeHttpsUrl(rawUrl: string): boolean {
  if (typeof rawUrl !== 'string' || rawUrl.trim().length === 0 || rawUrl.length > 2048) {
    return false;
  }
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === 'https:' && Boolean(parsed.hostname) && parsed.hostname.includes('.');
  } catch {
    return false;
  }
}

/**
 * Parses and validates optional custom shortcuts from JSON string.
 */
export function parseCustomShortcuts(rawJson: string | undefined): ShortcutItem[] {
  if (!rawJson || !rawJson.trim()) {
    return [];
  }
  try {
    const parsed = JSON.parse(rawJson);
    if (!Array.isArray(parsed)) {
      return [];
    }
    const result: ShortcutItem[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const id = typeof item.id === 'string' ? item.id.trim().replace(/[^a-zA-Z0-9_-]/g, '') : '';
      const name = typeof item.name === 'string' ? item.name.trim().slice(0, 80) : '';
      const url = typeof item.url === 'string' ? item.url.trim() : '';
      if (!id || !name || !isSafeHttpsUrl(url)) continue;

      const category =
        item.category === 'dizi_site' || item.category === 'bookmark' ? item.category : 'platform';
      const subtitle =
        typeof item.subtitle === 'string' && item.subtitle.trim()
          ? item.subtitle.trim().slice(0, 100)
          : '';
      const color =
        typeof item.color === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(item.color.trim())
          ? item.color.trim()
          : '#3b6b82';
      const badge =
        typeof item.badge === 'string' && item.badge.trim()
          ? item.badge.trim().slice(0, 6)
          : name.slice(0, 3).toUpperCase();
      const imageUrl =
        typeof item.imageUrl === 'string' && isSafeHttpsUrl(item.imageUrl.trim())
          ? item.imageUrl.trim()
          : undefined;

      result.push({
        id,
        name,
        subtitle,
        url,
        category,
        color,
        badge,
        ...(imageUrl ? { imageUrl } : {})
      });
    }
    return result;
  } catch {
    return [];
  }
}
