/**
 * ScreenMote Episode Sync - Background Service Worker (Manifest V3)
 * Tracks real video playback on supported streaming services and user-added sites,
 * syncing episode progress to the local ScreenMote server and optional bookmark folder.
 */

const OFFICIAL_STREAMING_HOSTS = [
  'tv.apple.com',
  'max.com',
  'hbomax.com',
  'netflix.com',
  'primevideo.com',
  'disneyplus.com',
  'crunchyroll.com'
];

const DEFAULT_SERVER_URL = 'http://localhost:3100';

function extractSeriesKey(title = '', rawUrl = '') {
  if (rawUrl) {
    try {
      const u = new URL(rawUrl);
      const mShow = u.pathname.match(/\/(?:show|series|title)\/([^/]+)/i);
      if (mShow && mShow[1]) {
        return mShow[1].toLowerCase().replace(/[^a-z0-9]/g, '');
      }
      const mEpisode = u.pathname.match(
        /\/(?:episode|bolum)\/([a-z0-9-]+?)(?:-\d+-season|-\d+-sezon|-\d+x\d+|-season-\d+|-sezon-\d+|-episode-\d+|-bolum-\d+|-s\d{1,2}e\d{1,3})/i
      );
      if (mEpisode && mEpisode[1]) {
        return mEpisode[1].toLowerCase().replace(/[^a-z0-9]/g, '');
      }
      const segments = u.pathname.split('/').filter(Boolean);
      for (const seg of segments) {
        const mSlug = seg.match(
          /^([a-z0-9-]+?)(?:-\d+-season|-\d+-sezon|-\d+x\d+|-season-\d+|-sezon-\d+|-s\d{1,2}e\d{1,3})/i
        );
        if (
          mSlug &&
          mSlug[1] &&
          !['show', 'series', 'episode', 'watch', 'dizi', 'bolum'].includes(mSlug[1].toLowerCase())
        ) {
          return mSlug[1].toLowerCase().replace(/[^a-z0-9]/g, '');
        }
      }
    } catch {
      // ignore
    }
  }

  let clean = title
    .replace(/\b(apple\s*tv\+?|hbo\s*max|netflix|prime\s*video|disney\+|crunchyroll|plex)\b/gi, '')
    .replace(/\s*\|\s*max\b/gi, '')
    .replace(/\s*-\s*max\b/gi, '')
    .replace(/^(?:watch|izle)\s+/i, '')
    .trim();
  clean = clean.replace(/^[|\-–—•\s]+|[|\-–—•\s]+$/g, '');

  const parenMatch = clean.match(/^(.*?)\s*\((?:season|sezon|series|\d)/i);
  if (parenMatch && parenMatch[1]) {
    const beforeParen = parenMatch[1].trim();
    const parts = beforeParen.split(/\s+[-–—]\s+/);
    if (parts.length >= 2) {
      const candidateSeries = parts[parts.length - 1].trim();
      if (candidateSeries.length > 1) {
        return candidateSeries.toLowerCase().replace(/[^a-z0-9]/g, '');
      }
    } else if (beforeParen.length > 1) {
      return beforeParen.toLowerCase().replace(/[^a-z0-9]/g, '');
    }
  }

  const match = clean.match(
    /^(.+?)(?:\s+\d+\.?\s*(?:sezon|season|bölüm|bolum|episode|series)|\s+s\d{1,2}[\s•·\-]*e\d{1,3}|\s+\d{1,2}x\d{1,3}|(?:\s*[-|•–—]\s*(?:season|sezon|s\d|series)))/i
  );
  if (match && match[1].trim().length > 1) {
    return match[1].trim().toLowerCase().replace(/[^a-z0-9]/g, '');
  }

  return clean.toLowerCase().replace(/[^a-z0-9]/g, '') || 'series';
}

function extractSeasonAndEpisode(rawTitle = '', rawUrl = '') {
  const seTitleMatch1 = rawTitle.match(
    /(\d+)\s*\.?\s*(?:sezon|season|series)[\s•·\-–—|,:]*(\d+)\s*\.?\s*(?:b[öo]l[üu]m|episode|ep\.?)/i
  );
  if (seTitleMatch1) {
    return { season: Number(seTitleMatch1[1]), episode: Number(seTitleMatch1[2]) };
  }

  const seTitleMatch2 = rawTitle.match(
    /(?:sezon|season|series)\s*(\d+)[\s•·\-–—|,:]*(?:b[öo]l[üu]m|episode|ep\.?)\s*(\d+)/i
  );
  if (seTitleMatch2) {
    return { season: Number(seTitleMatch2[1]), episode: Number(seTitleMatch2[2]) };
  }

  const seCompactMatch = rawTitle.match(/\bs(\d{1,2})[\s•·\-]*e(\d{1,3})\b/i);
  if (seCompactMatch) {
    return { season: Number(seCompactMatch[1]), episode: Number(seCompactMatch[2]) };
  }

  const seXMatch = rawTitle.match(/\b(\d{1,2})x(\d{1,3})\b/i);
  if (seXMatch) {
    return { season: Number(seXMatch[1]), episode: Number(seXMatch[2]) };
  }

  const seUrlMatch =
    rawUrl.match(/(?:sezon|season)-(\d+)\/(?:bolum|episode)-(\d+)/i) ??
    rawUrl.match(/(?:sezon|season)[-_](\d+)[-_](?:bolum|episode)[-_](\d+)/i) ??
    rawUrl.match(/(\d+)-(?:sezon|season)-(\d+)-(?:bolum|episode)/i) ??
    rawUrl.match(/[-/](\d{1,2})x(\d{1,3})(?:$|[-/?#])/i) ??
    rawUrl.match(/[-/]s(\d{1,2})[-_]?e(\d{1,3})(?:$|[-/?#])/i);

  if (seUrlMatch) {
    return { season: Number(seUrlMatch[1]), episode: Number(seUrlMatch[2]) };
  }

  const epOnlyTitle =
    rawTitle.match(/(?:b[öo]l[üu]m|episode|ep\.?)\s*(\d+)/i) ??
    rawTitle.match(/(\d+)\s*\.?\s*(?:b[öo]l[üu]m|episode|ep\.?)/i);
  if (epOnlyTitle) {
    return { episode: Number(epOnlyTitle[1]) };
  }

  const epOnlyUrl =
    rawUrl.match(/(?:bolum|episode)-(\d+)/i) ?? rawUrl.match(/(\d+)-(?:bolum|episode)/i);
  if (epOnlyUrl) {
    return { episode: Number(epOnlyUrl[1]) };
  }

  const seasonOnlyTitle =
    rawTitle.match(/(?:sezon|season|series)\s*(\d+)/i) ??
    rawTitle.match(/(\d+)\s*\.?\s*(?:sezon|season|series)/i);
  if (seasonOnlyTitle) {
    return { season: Number(seasonOnlyTitle[1]) };
  }

  return {};
}

function formatCleanSeriesAndEpisode(key, rawTitle = '', rawUrl = '') {
  const { season, episode } = extractSeasonAndEpisode(rawTitle, rawUrl);
  const episodeLabel =
    season && episode
      ? `S${season} • E${episode}`
      : episode
        ? `E${episode}`
        : season
          ? `S${season}`
          : 'Latest Episode';

  let cleaned = rawTitle
    .replace(/\b(apple\s*tv\+?|hbo\s*max|netflix|prime\s*video|disney\+|crunchyroll|plex)\b/gi, '')
    .replace(/\s*\|\s*max\b/gi, '')
    .replace(/\s*-\s*max\b/gi, '')
    .replace(/^(?:watch|izle)\s+/i, '');

  const parenMatch = cleaned.match(/^(.*?)\s*\((?:season|sezon|series|\d)/i);
  if (parenMatch && parenMatch[1]) {
    const beforeParen = parenMatch[1].trim();
    const parts = beforeParen.split(/\s+[-–—]\s+/);
    cleaned = parts.length >= 2 ? parts[parts.length - 1].trim() : beforeParen;
  } else {
    cleaned = cleaned
      .replace(/[-|•–—]\s*(?:season|sezon|series).*$/i, '')
      .replace(/(\d+)\s*\.?\s*(?:sezon|season|series).*$/i, '')
      .replace(/\bs\d{1,2}[\s•·\-]*e\d{1,3}\b.*$/i, '')
      .replace(/\b\d{1,2}x\d{1,3}\b.*$/i, '')
      .replace(/(\d+)\s*\.?\s*b[öo]l[üu]m.*$/i, '')
      .replace(/(?:episode|ep\.?)\s*\d+.*$/i, '')
      .replace(/[|\-–—•]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  if (!cleaned || cleaned.length < 2) {
    cleaned = key.charAt(0).toUpperCase() + key.slice(1);
  }

  return { seriesTitle: cleaned.slice(0, 60), episodeLabel, season, episode };
}

function isEpisodeUrl(url, title = '', customSites = []) {
  if (!url || !url.startsWith('https://')) return false;

  let hostname = '';
  try {
    hostname = new URL(url).hostname.toLowerCase();
  } catch {
    return false;
  }

  const isOfficialSite = OFFICIAL_STREAMING_HOSTS.some(
    (host) => hostname === host || hostname.endsWith('.' + host)
  );
  const isCustomSite = customSites.some((site) => {
    const cleanSite = site.trim().toLowerCase();
    return cleanSite && (hostname === cleanSite || hostname.endsWith('.' + cleanSite));
  });

  if (!isOfficialSite && !isCustomSite) {
    return false;
  }

  const se = extractSeasonAndEpisode(title, url);
  if (se.episode) {
    return true;
  }

  return /\/episode\/|\/video\/watch\/|\/watch\/|\/bolum\//i.test(url);
}

async function getSettings() {
  const defaults = {
    serverUrl: DEFAULT_SERVER_URL,
    progressToken: '',
    delaySeconds: 60,
    newSeriesDelaySeconds: 300,
    customSites: [],
    autoSyncBookmarks: true
  };
  const stored = await chrome.storage.local.get(defaults);
  return { ...defaults, ...stored };
}

async function isSeriesAlreadyTracked(seriesKey, settings) {
  if (!seriesKey) return false;

  try {
    const cacheData = await chrome.storage.session.get('trackedKeysCache');
    const cache = cacheData.trackedKeysCache;
    if (cache && Array.isArray(cache.keys) && Date.now() - cache.fetchedAt < 60000) {
      return cache.keys.includes(seriesKey);
    }

    const serverUrl = settings.serverUrl.replace(/\/+$/, '');
    const headers = {};
    if (settings.progressToken) {
      headers['X-Progress-Token'] = settings.progressToken;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    const res = await fetch(`${serverUrl}/api/progress`, {
      headers,
      signal: controller.signal
    });
    clearTimeout(timer);

    if (res.ok) {
      const json = await res.json();
      const keys = Array.isArray(json.entries)
        ? json.entries.map((e) => e.key).filter(Boolean)
        : [];
      await chrome.storage.session.set({
        trackedKeysCache: { keys, fetchedAt: Date.now() }
      });
      return keys.includes(seriesKey);
    }
  } catch {
    // Server offline — fall back to Chrome bookmarks check
  }

  try {
    const folderId = await getOrCreateWatchlistFolder();
    const children = await chrome.bookmarks.getChildren(folderId);
    return children.some((child) => {
      if (!child.url) return false;
      return extractSeriesKey(child.title || '', child.url) === seriesKey;
    });
  } catch {
    return false;
  }
}

async function getOrCreateWatchlistFolder() {
  const tree = await chrome.bookmarks.getTree();
  const folderNames = ['screenmote', 'watchlist', 'shows', 'series', 'dizi'];

  function findFolder(node) {
    if (!node) return null;
    if (
      !node.url &&
      typeof node.title === 'string' &&
      folderNames.some((kw) => node.title.toLowerCase().includes(kw))
    ) {
      return node.id;
    }
    if (Array.isArray(node.children)) {
      for (const child of node.children) {
        const found = findFolder(child);
        if (found) return found;
      }
    }
    return null;
  }

  const existingId = findFolder(tree[0]);
  if (existingId) return existingId;

  const created = await chrome.bookmarks.create({
    parentId: '1',
    title: 'ScreenMote Watchlist'
  });
  return created.id;
}

async function syncBookmarkForSeries(title, url, savedEntry = null) {
  try {
    const folderId = await getOrCreateWatchlistFolder();
    const children = await chrome.bookmarks.getChildren(folderId);

    const targetKey = savedEntry?.key || extractSeriesKey(title, url);
    let bookmarkTitle = title;
    if (savedEntry?.title && savedEntry?.episodeLabel) {
      bookmarkTitle = `${savedEntry.title} - ${savedEntry.episodeLabel}`;
    } else {
      const { seriesTitle, episodeLabel } = formatCleanSeriesAndEpisode(targetKey, title, url);
      bookmarkTitle = `${seriesTitle} - ${episodeLabel}`;
    }

    const matchingBookmarks = [];
    for (const child of children) {
      if (child.url) {
        const childKey = extractSeriesKey(child.title || '', child.url);
        if (childKey === targetKey) {
          matchingBookmarks.push(child);
        }
      }
    }

    if (matchingBookmarks.length > 0) {
      await chrome.bookmarks.update(matchingBookmarks[0].id, {
        title: bookmarkTitle,
        url
      });
      for (let i = 1; i < matchingBookmarks.length; i++) {
        await chrome.bookmarks.remove(matchingBookmarks[i].id).catch(() => {});
      }
    } else {
      await chrome.bookmarks.create({
        parentId: folderId,
        title: bookmarkTitle,
        url
      });
    }
  } catch (err) {
    console.error('[ScreenMote] Bookmark sync error:', err);
  }
}

async function sendProgressToServer(url, title, { completed = false } = {}) {
  const settings = await getSettings();
  const serverUrl = settings.serverUrl.replace(/\/+$/, '');

  const headers = { 'Content-Type': 'application/json' };
  if (settings.progressToken) {
    headers['X-Progress-Token'] = settings.progressToken;
  }

  const res = await fetch(`${serverUrl}/api/progress`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ url, title, completed })
  });

  if (!res.ok) {
    throw new Error(`Server returned HTTP ${res.status}`);
  }

  await chrome.storage.session.remove('trackedKeysCache').catch(() => {});
  return await res.json();
}

async function notifyActiveTabCandidate(url, title) {
  try {
    const settings = await getSettings();
    const serverUrl = settings.serverUrl.replace(/\/+$/, '');

    const headers = { 'Content-Type': 'application/json' };
    if (settings.progressToken) {
      headers['X-Progress-Token'] = settings.progressToken;
    }

    await fetch(`${serverUrl}/api/progress/active-tab`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ url, title })
    });
  } catch {
    // Ignore server offline errors
  }
}

async function executeSave(tabId, url, title, { completed = false } = {}) {
  try {
    const result = await sendProgressToServer(url, title, { completed });
    const savedEntry = result?.entry || null;
    const finalUrl = savedEntry?.url || url;
    const finalTitle = savedEntry?.title || title;

    const settings = await getSettings();
    if (settings.autoSyncBookmarks) {
      await syncBookmarkForSeries(title, finalUrl, savedEntry);
    }

    if (tabId) {
      await chrome.action.setBadgeText({ tabId, text: completed ? '⏭' : '✓' });
      await chrome.action.setBadgeBackgroundColor({ tabId, color: '#059669' });
    }

    await chrome.storage.local.set({
      lastSaved: {
        title: finalTitle,
        url: finalUrl,
        savedAt: Date.now()
      }
    });
  } catch (err) {
    console.warn('[ScreenMote] Failed to save progress:', err);
    if (tabId) {
      await chrome.action.setBadgeText({ tabId, text: '!' });
      await chrome.action.setBadgeBackgroundColor({ tabId, color: '#dc2626' });
    }
  }
}

chrome.runtime.onInstalled.addListener(async (details) => {
  if (details.reason === 'install') {
    await chrome.storage.local.set({
      serverUrl: DEFAULT_SERVER_URL,
      delaySeconds: 60,
      newSeriesDelaySeconds: 300,
      autoSyncBookmarks: true,
      customSites: []
    });
  }
});

async function handleTabEpisodeChange(tabId, currentUrl, currentTitle = '', domHint = '') {
  if (!currentUrl) return;

  const settings = await getSettings();
  const titleForMatch =
    !extractSeasonAndEpisode(currentTitle, currentUrl).episode && domHint
      ? `${currentTitle} ${domHint}`.trim()
      : currentTitle;

  const isMatch = isEpisodeUrl(currentUrl, titleForMatch, settings.customSites);

  if (isMatch) {
    const sessionKey = `tab_${tabId}`;
    const sessionData = await chrome.storage.session.get(sessionKey);
    const existing = sessionData[sessionKey];

    if (existing && existing.url === currentUrl) {
      if (titleForMatch && titleForMatch !== existing.title) {
        await chrome.storage.session.set({
          [sessionKey]: { ...existing, title: titleForMatch }
        });
        await notifyActiveTabCandidate(currentUrl, titleForMatch);
      }
      return;
    }

    const seriesKey = extractSeriesKey(titleForMatch, currentUrl);
    const isExistingSeries = await isSeriesAlreadyTracked(seriesKey, settings);
    const requiredSeconds = isExistingSeries
      ? Number(settings.delaySeconds) || 60
      : Number(settings.newSeriesDelaySeconds) || 300;

    await chrome.storage.session.set({
      [sessionKey]: {
        tabId,
        url: currentUrl,
        title: titleForMatch,
        seriesKey,
        isExistingSeries,
        requiredSeconds,
        hasHeartbeat: false,
        hasVideo: false,
        hasIframe: false,
        isPlaying: false,
        videoWatchedSeconds: 0,
        fallbackWatchedSeconds: 0,
        lastFallbackTickAt: Date.now(),
        savedCurrent: false,
        savedCompleted: false,
        startedAt: Date.now()
      }
    });

    chrome.alarms.create(`watch-fallback-${tabId}`, { periodInMinutes: 0.5 });
    await notifyActiveTabCandidate(currentUrl, titleForMatch);
    await chrome.action.setBadgeText({ tabId, text: '⏱' });
    await chrome.action.setBadgeBackgroundColor({ tabId, color: '#0891b2' });
  } else {
    chrome.alarms.clear(`watch-fallback-${tabId}`);
    chrome.storage.session.remove(`tab_${tabId}`);
    chrome.action.setBadgeText({ tabId, text: '' }).catch(() => {});
  }
}

async function handlePlaybackHeartbeat(tabId, msg) {
  const sessionKey = `tab_${tabId}`;
  let sessionData = await chrome.storage.session.get(sessionKey);
  let state = sessionData[sessionKey];

  if (!state && msg.isTopFrame && msg.url) {
    await handleTabEpisodeChange(tabId, msg.url, msg.title || '');
    sessionData = await chrome.storage.session.get(sessionKey);
    state = sessionData[sessionKey];
  }

  if (!state) return;

  if (!state.hasHeartbeat) {
    state.hasHeartbeat = true;
    chrome.alarms.clear(`watch-fallback-${tabId}`).catch(() => {});
  }

  const now = Date.now();
  if (msg.isTopFrame && msg.title && !state.title) {
    state.title = msg.title;
  }
  if (msg.hasIframe) {
    state.hasIframe = true;
  }

  const reportedDuration = Number(msg.duration) || 0;
  const reportedCurrentTime = Number(msg.currentTime) || 0;
  const isValidEpisodeVideo = Boolean(msg.hasVideo) && !(reportedDuration > 0 && reportedDuration < 180);

  if (isValidEpisodeVideo) {
    state.hasVideo = true;
    state.isPlaying = Boolean(msg.isPlaying);
    const reportedWatched = Number(msg.watchedSeconds) || 0;
    if (reportedWatched > state.videoWatchedSeconds) {
      state.videoWatchedSeconds = reportedWatched;
    }
  } else if (!state.hasVideo) {
    let isActivelyWatching = false;
    try {
      const tab = await chrome.tabs.get(tabId);
      const win = await chrome.windows.get(tab.windowId);
      isActivelyWatching =
        Boolean(tab.audible) || (Boolean(tab.active) && Boolean(win.focused) && Boolean(msg.isVisible));
    } catch {
      isActivelyWatching = false;
    }

    if (isActivelyWatching) {
      if (state.lastFallbackTickAt) {
        const deltaSec = (now - state.lastFallbackTickAt) / 1000;
        if (deltaSec > 0 && deltaSec <= 25) {
          state.fallbackWatchedSeconds += deltaSec;
        }
      }
      state.lastFallbackTickAt = now;
    } else {
      state.lastFallbackTickAt = null;
    }
  }

  const effectiveSeconds = state.hasVideo
    ? state.videoWatchedSeconds
    : state.fallbackWatchedSeconds;

  if (!state.savedCurrent && effectiveSeconds >= state.requiredSeconds) {
    state.savedCurrent = true;
    await chrome.storage.session.set({ [sessionKey]: state });
    await executeSave(tabId, state.url, state.title, { completed: false });
  }

  const isCompletedLongEpisode =
    isValidEpisodeVideo &&
    reportedDuration >= 300 &&
    reportedCurrentTime >= reportedDuration * 0.88 &&
    (Boolean(msg.ended) || Boolean(msg.isNearEnd));

  if (isCompletedLongEpisode && !state.savedCompleted && state.videoWatchedSeconds >= 60) {
    state.savedCompleted = true;
    state.savedCurrent = true;
    await chrome.storage.session.set({ [sessionKey]: state });
    await executeSave(tabId, state.url, state.title, { completed: true });
    return;
  }

  await chrome.storage.session.set({ [sessionKey]: state });
}

chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  const currentUrl = changeInfo.url || tab.url;
  if (!currentUrl) return;
  await handleTabEpisodeChange(tabId, currentUrl, tab.title || '');
});

chrome.tabs.onRemoved.addListener((tabId) => {
  chrome.alarms.clear(`watch-fallback-${tabId}`);
  chrome.storage.session.remove([`tab_${tabId}`]);
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (!alarm.name.startsWith('watch-fallback-')) return;
  const tabId = Number(alarm.name.replace('watch-fallback-', ''));
  if (!tabId) return;

  const sessionKey = `tab_${tabId}`;
  const sessionData = await chrome.storage.session.get(sessionKey);
  const state = sessionData[sessionKey];
  if (!state || state.hasHeartbeat || state.savedCurrent) {
    chrome.alarms.clear(alarm.name).catch(() => {});
    return;
  }

  try {
    const tab = await chrome.tabs.get(tabId);
    if (!tab || tab.url !== state.url) {
      chrome.alarms.clear(alarm.name).catch(() => {});
      return;
    }

    const win = await chrome.windows.get(tab.windowId);
    const isActivelyWatching = Boolean(tab.audible) || (Boolean(tab.active) && Boolean(win.focused));
    const now = Date.now();

    if (isActivelyWatching) {
      if (state.lastFallbackTickAt) {
        const deltaSec = (now - state.lastFallbackTickAt) / 1000;
        if (deltaSec > 0 && deltaSec <= 90) {
          state.fallbackWatchedSeconds += deltaSec;
        }
      }
      state.lastFallbackTickAt = now;
    } else {
      state.lastFallbackTickAt = null;
    }

    if (tab.title && !state.title) {
      state.title = tab.title;
    }

    if (!state.savedCurrent && state.fallbackWatchedSeconds >= state.requiredSeconds) {
      state.savedCurrent = true;
      await chrome.storage.session.set({ [sessionKey]: state });
      await executeSave(tabId, state.url, tab.title || state.title, { completed: false });
      chrome.alarms.clear(alarm.name).catch(() => {});
      return;
    }

    await chrome.storage.session.set({ [sessionKey]: state });
  } catch {
    chrome.alarms.clear(alarm.name).catch(() => {});
    await chrome.storage.session.remove(sessionKey);
  }
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  (async () => {
    switch (msg.type) {
      case 'PAGE_UPDATED': {
        const tabId = sender.tab?.id;
        if (tabId && msg.url) {
          await handleTabEpisodeChange(
            tabId,
            msg.url,
            msg.title || sender.tab?.title || '',
            msg.domHint || ''
          );
        }
        sendResponse({ ok: true });
        break;
      }

      case 'PLAYBACK_HEARTBEAT': {
        const tabId = sender.tab?.id;
        if (tabId) {
          await handlePlaybackHeartbeat(tabId, msg);
        }
        sendResponse({ ok: true });
        break;
      }

      case 'GET_STATUS': {
        const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (!activeTab || !activeTab.id) {
          sendResponse({ ok: false, error: 'No active tab found' });
          return;
        }

        const settings = await getSettings();
        const sessionData = await chrome.storage.session.get([`tab_${activeTab.id}`]);
        const pending = sessionData[`tab_${activeTab.id}`];
        const effectiveTitle = pending?.title || activeTab.title || '';
        const isEpisode =
          Boolean(pending) ||
          isEpisodeUrl(activeTab.url || '', effectiveTitle, settings.customSites);

        let hostname = '';
        try {
          hostname = new URL(activeTab.url || '').hostname;
        } catch {
          // ignore
        }

        let parsed = null;
        if (isEpisode) {
          const key = extractSeriesKey(effectiveTitle, activeTab.url || '');
          parsed = formatCleanSeriesAndEpisode(key, effectiveTitle, activeTab.url || '');
        }

        const watchedSeconds = pending
          ? Math.floor(pending.hasVideo ? pending.videoWatchedSeconds : pending.fallbackWatchedSeconds)
          : 0;

        sendResponse({
          ok: true,
          tabId: activeTab.id,
          url: activeTab.url,
          title: effectiveTitle,
          hostname,
          isEpisode,
          isPending: Boolean(pending && !pending.savedCurrent),
          watchState: pending
            ? {
                isExistingSeries: Boolean(pending.isExistingSeries),
                requiredSeconds: pending.requiredSeconds,
                watchedSeconds,
                hasVideo: Boolean(pending.hasVideo),
                isPlaying: Boolean(pending.isPlaying),
                savedCurrent: Boolean(pending.savedCurrent),
                savedCompleted: Boolean(pending.savedCompleted)
              }
            : null,
          parsed,
          settings
        });
        break;
      }

      case 'SAVE_NOW': {
        const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (!activeTab || !activeTab.url) {
          sendResponse({ ok: false, error: 'No active tab' });
          return;
        }
        await executeSave(activeTab.id, activeTab.url, activeTab.title || '');
        sendResponse({ ok: true });
        break;
      }

      case 'ADD_CUSTOM_SITE': {
        const domain = (msg.domain || '').trim().toLowerCase();
        if (!domain) {
          sendResponse({ ok: false, error: 'Invalid domain' });
          return;
        }
        const settings = await getSettings();
        const updated = Array.from(new Set([...settings.customSites, domain]));
        await chrome.storage.local.set({ customSites: updated });
        sendResponse({ ok: true, customSites: updated });
        break;
      }

      default:
        sendResponse({ ok: false, error: 'Unknown message' });
        break;
    }
  })();

  return true;
});
