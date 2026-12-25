import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  advanceProgressEpisode,
  buildNextEpisode,
  deleteProgress,
  loadProgress,
  progressEntryToShortcut,
  upsertProgress
} from '../server/progress.js';
import {
  extractSeasonAndEpisode,
  extractSeriesKey,
  formatCleanSeriesAndEpisode,
  getColorForHost
} from '../server/bookmarks.js';
import { createServer, type RunningServer } from '../server/index.js';

describe('Progress Engine Unit Tests', () => {
  let tempFilePath: string;

  beforeEach(() => {
    tempFilePath = path.join(
      os.tmpdir(),
      `test-progress-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.json`
    );
  });

  afterEach(() => {
    try {
      if (fs.existsSync(tempFilePath)) {
        fs.unlinkSync(tempFilePath);
      }
    } catch {
      // ignore
    }
  });

  it('correctly extracts series keys and season/episode numbers from various URL and title patterns', () => {
    // 1. Dash slug format (season/episode)
    const key1 = extractSeriesKey(
      'Seinfeld Season 3 Episode 3',
      'https://stream.example.com/seinfeld-3-season-3-episode-hd1/'
    );
    expect(key1).toBe('seinfeld');

    const se1 = extractSeasonAndEpisode(
      'Seinfeld Season 3 Episode 3',
      'https://stream.example.com/seinfeld-3-season-3-episode-hd1/'
    );
    expect(se1).toEqual({ season: 3, episode: 3 });

    // 2. Nested path format (/show/.../season-X/episode-Y)
    const key2 = extractSeriesKey(
      'The Marvelous Mrs. Maisel Season 4 Episode 1',
      'https://stream.example.com/show/the-marvelous-mrs-maisel/season-4/episode-1'
    );
    expect(key2).toBe('themarvelousmrsmaisel');

    const se2 = extractSeasonAndEpisode(
      '',
      'https://stream.example.com/show/the-marvelous-mrs-maisel/season-4/episode-1'
    );
    expect(se2).toEqual({ season: 4, episode: 1 });

    // 3. Compact SxY format
    const key3 = extractSeriesKey(
      'The White Lotus 2x2',
      'https://stream.example.com/episode/the-white-lotus-2x2'
    );
    expect(key3).toBe('thewhitelotus');

    const se3 = extractSeasonAndEpisode(
      'The White Lotus',
      'https://stream.example.com/episode/the-white-lotus-2x2'
    );
    expect(se3).toEqual({ season: 2, episode: 2 });

    // 4. Clean formatting
    const formatted = formatCleanSeriesAndEpisode(
      key1,
      'Seinfeld 3. Sezon 3. Bölüm 1080p Full HD',
      'https://stream.example.com/seinfeld-3-sezon-3-bolum-hd1/'
    );
    expect(formatted.seriesTitle).toBe('Seinfeld');
    expect(formatted.episodeLabel).toBe('S3 • E3');

    // 5. Apple TV format
    const keyApple = extractSeriesKey(
      'Biscuits - Ted Lasso (Season 1, Episode 2) - Apple TV+',
      'https://tv.apple.com/us/episode/biscuits/umc.cmc.2435'
    );
    expect(keyApple).toBe('tedlasso');

    const seApple = extractSeasonAndEpisode(
      'Biscuits - Ted Lasso (Season 1, Episode 2) - Apple TV+',
      'https://tv.apple.com/us/episode/biscuits/umc.cmc.2435'
    );
    expect(seApple).toEqual({ season: 1, episode: 2 });

    const formattedApple = formatCleanSeriesAndEpisode(
      keyApple,
      'Biscuits - Ted Lasso (Season 1, Episode 2) - Apple TV+',
      'https://tv.apple.com/us/episode/biscuits/umc.cmc.2435'
    );
    expect(formattedApple.seriesTitle).toBe('Ted Lasso');
    expect(formattedApple.episodeLabel).toBe('S1 • E2');

    // 6. Localized Apple TV format
    const keyAppleTr = extractSeriesKey(
      'Severance (1. Sezon, 1. Bölüm) - Apple TV',
      'https://tv.apple.com/tr/episode/pilot/umc.cmc.1488ez4dp942etebq3p85k1np'
    );
    expect(keyAppleTr).toBe('severance');

    const formattedAppleTr = formatCleanSeriesAndEpisode(
      keyAppleTr,
      'Severance (1. Sezon, 1. Bölüm) - Apple TV',
      'https://tv.apple.com/tr/episode/pilot/umc.cmc.1488ez4dp942etebq3p85k1np'
    );
    expect(formattedAppleTr.seriesTitle).toBe('Severance');
    expect(formattedAppleTr.episodeLabel).toBe('S1 • E1');

    // 7. Max (HBO Max) format
    const keyMax = extractSeriesKey(
      "Watch Succession - Season 4, Episode 3: Connor's Wedding | Max",
      'https://play.max.com/video/watch/12345'
    );
    expect(keyMax).toBe('succession');

    const seMax = extractSeasonAndEpisode(
      "Watch Succession - Season 4, Episode 3: Connor's Wedding | Max",
      'https://play.max.com/video/watch/12345'
    );
    expect(seMax).toEqual({ season: 4, episode: 3 });

    const formattedMax = formatCleanSeriesAndEpisode(
      keyMax,
      "Watch Succession - Season 4, Episode 3: Connor's Wedding | Max",
      'https://play.max.com/video/watch/12345'
    );
    expect(formattedMax.seriesTitle).toBe('Succession');
    expect(formattedMax.episodeLabel).toBe('S4 • E3');

    // 8. Max S1 E4 format
    const keyPenguin = extractSeriesKey(
      "Watch The Penguin - Season 1 Episode 4: Cent'Anni | Max",
      'https://play.max.com/episode/urn:hbo:episode:98765'
    );
    expect(keyPenguin).toBe('thepenguin');

    const formattedPenguin = formatCleanSeriesAndEpisode(
      keyPenguin,
      "Watch The Penguin - Season 1 Episode 4: Cent'Anni | Max",
      'https://play.max.com/episode/urn:hbo:episode:98765'
    );
    expect(formattedPenguin.seriesTitle).toBe('The Penguin');
    expect(formattedPenguin.episodeLabel).toBe('S1 • E4');

    // 9. Host colors for official platforms
    expect(getColorForHost('tv.apple.com')).toBe('#475569');
    expect(getColorForHost('play.max.com')).toBe('#4f46e5');
    expect(getColorForHost('play.hbomax.com')).toBe('#4f46e5');
    expect(getColorForHost('www.netflix.com')).toBe('#dc2626');
  });

  it('upserts progress, enforces single entry per series key, and updates latest episode', () => {
    const entry1 = upsertProgress(
      {
        url: 'https://stream.example.com/seinfeld-3-season-3-episode/',
        title: 'Seinfeld Season 3 Episode 3'
      },
      tempFilePath
    );
    expect(entry1.key).toBe('seinfeld');
    expect(entry1.season).toBe(3);
    expect(entry1.episode).toBe(3);

    let list = loadProgress(tempFilePath);
    expect(list).toHaveLength(1);
    expect(list[0].episode).toBe(3);

    const entry2 = upsertProgress(
      {
        url: 'https://stream.example.com/seinfeld-3-season-4-episode/',
        title: 'Seinfeld Season 3 Episode 4'
      },
      tempFilePath
    );
    expect(entry2.key).toBe('seinfeld');
    expect(entry2.episode).toBe(4);

    list = loadProgress(tempFilePath);
    expect(list).toHaveLength(1);
    expect(list[0].episode).toBe(4);
    expect(list[0].episodeLabel).toBe('S3 • E4');

    upsertProgress(
      {
        url: 'https://stream.example.com/death-note-1-season-29-episode',
        title: 'Death Note Season 1 Episode 29'
      },
      tempFilePath
    );
    list = loadProgress(tempFilePath);
    expect(list).toHaveLength(2);
    expect(list[0].key).toBe('deathnote');
  });

  it('buildNextEpisode properly increments episode numbers and updates URL patterns', () => {
    const next1 = buildNextEpisode({
      key: 'seinfeld',
      title: 'Seinfeld',
      season: 3,
      episode: 3,
      episodeLabel: 'S3 • E3',
      url: 'https://stream.example.com/seinfeld-3-season-3-episode/',
      host: 'stream.example.com',
      updatedAt: Date.now()
    });
    expect(next1.episode).toBe(4);
    expect(next1.episodeLabel).toBe('S3 • E4');
    expect(next1.url).toBe('https://stream.example.com/seinfeld-3-season-4-episode/');

    const next2 = buildNextEpisode({
      key: 'themarvelousmrsmaisel',
      title: 'The Marvelous Mrs. Maisel',
      season: 4,
      episode: 1,
      episodeLabel: 'S4 • E1',
      url: 'https://stream.example.com/show/the-marvelous-mrs-maisel/season-4/episode-1',
      host: 'stream.example.com',
      updatedAt: Date.now()
    });
    expect(next2.episode).toBe(2);
    expect(next2.episodeLabel).toBe('S4 • E2');
    expect(next2.url).toBe('https://stream.example.com/show/the-marvelous-mrs-maisel/season-4/episode-2');

    const next3 = buildNextEpisode({
      key: 'thewhitelotus',
      title: 'The White Lotus',
      season: 2,
      episode: 2,
      episodeLabel: 'S2 • E2',
      url: 'https://stream.example.com/episode/the-white-lotus-2x2',
      host: 'stream.example.com',
      updatedAt: Date.now()
    });
    expect(next3.episode).toBe(3);
    expect(next3.episodeLabel).toBe('S2 • E3');
    expect(next3.url).toBe('https://stream.example.com/episode/the-white-lotus-2x3');
  });

  it('advanceProgressEpisode advances stored entry in progress.json', () => {
    upsertProgress(
      {
        url: 'https://stream.example.com/seinfeld-3-season-3-episode/',
        title: 'Seinfeld Season 3 Episode 3'
      },
      tempFilePath
    );

    const advanced = advanceProgressEpisode('seinfeld', tempFilePath);
    expect(advanced).not.toBeNull();
    expect(advanced?.episode).toBe(4);
    expect(advanced?.episodeLabel).toBe('S3 • E4');
    expect(advanced?.url).toBe('https://stream.example.com/seinfeld-3-season-4-episode/');

    const list = loadProgress(tempFilePath);
    expect(list[0].episode).toBe(4);
  });

  it('deletes progress entry and converts entry to shortcut item correctly', () => {
    const entry = upsertProgress(
      {
        url: 'https://stream.example.com/seinfeld-3-season-3-episode/',
        title: 'Seinfeld Season 3 Episode 3'
      },
      tempFilePath
    );

    const sc = progressEntryToShortcut(entry);
    expect(sc.id).toBe('bm-series-seinfeld');
    expect(sc.category).toBe('bookmark');
    expect(sc.name).toBe('Seinfeld');
    expect(sc.subtitle).toBe('S3 • E3');

    const deleted = deleteProgress('seinfeld', tempFilePath);
    expect(deleted).toBe(true);
    expect(loadProgress(tempFilePath)).toHaveLength(0);
  });
});

describe('HTTP /api/progress API Integration', () => {
  let server: RunningServer | null = null;
  let tempFilePath: string;

  beforeEach(async () => {
    tempFilePath = path.join(
      os.tmpdir(),
      `test-http-progress-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.json`
    );

    server = await createServer(
      {
        port: 0,
        host: '127.0.0.1',
        allowLan: false,
        youtubeApiKey: null,
        progressFilePath: tempFilePath,
        progressToken: 'secret123'
      },
      { isProduction: true }
    );
  });

  afterEach(async () => {
    if (server) {
      await server.close();
      server = null;
    }
    try {
      if (fs.existsSync(tempFilePath)) {
        fs.unlinkSync(tempFilePath);
      }
    } catch {
      // ignore
    }
  });

  it('rejects unauthenticated requests when progressToken is configured', async () => {
    const res = await fetch(`http://127.0.0.1:${server!.port}/api/progress`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: 'https://stream.example.com/test-1-season-1-episode' })
    });
    expect(res.status).toBe(401);
  });

  it('accepts authenticated POST /api/progress and returns the saved entry', async () => {
    const res = await fetch(`http://127.0.0.1:${server!.port}/api/progress`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Progress-Token': 'secret123'
      },
      body: JSON.stringify({
        url: 'https://stream.example.com/seinfeld-3-season-3-episode/',
        title: 'Seinfeld Season 3 Episode 3'
      })
    });

    expect(res.status).toBe(200);
    const data = (await res.json()) as { ok: boolean; entry: { key: string; episode: number } };
    expect(data.ok).toBe(true);
    expect(data.entry.key).toBe('seinfeld');
    expect(data.entry.episode).toBe(3);

    const getRes = await fetch(`http://127.0.0.1:${server!.port}/api/progress`, {
      headers: { 'X-Progress-Token': 'secret123' }
    });
    const getData = (await getRes.json()) as { ok: boolean; entries: Array<{ key: string }> };
    expect(getData.ok).toBe(true);
    expect(getData.entries.some((e) => e.key === 'seinfeld')).toBe(true);

    const advRes = await fetch(
      `http://127.0.0.1:${server!.port}/api/progress/seinfeld/advance`,
      {
        method: 'POST',
        headers: { 'X-Progress-Token': 'secret123' }
      }
    );
    expect(advRes.status).toBe(200);
    const advData = (await advRes.json()) as { ok: boolean; entry: { episode: number } };
    expect(advData.entry.episode).toBe(4);

    const delRes = await fetch(`http://127.0.0.1:${server!.port}/api/progress/seinfeld`, {
      method: 'DELETE',
      headers: { 'X-Progress-Token': 'secret123' }
    });
    expect(delRes.status).toBe(200);
    const delData = (await delRes.json()) as { ok: boolean; deleted: boolean };
    expect(delData.deleted).toBe(true);
  });

  it('advances to next episode when completed=true and preserves episode info on overview saves', () => {
    const first = upsertProgress(
      {
        url: 'https://stream.example.com/seinfeld-3-season-3-episode/',
        title: 'Seinfeld Season 3 Episode 3',
        completed: true
      },
      tempFilePath
    );
    expect(first.season).toBe(3);
    expect(first.episode).toBe(4);
    expect(first.episodeLabel).toBe('S3 • E4');
    expect(first.url).toBe('https://stream.example.com/seinfeld-3-season-4-episode/');

    const afterOverview = upsertProgress(
      {
        url: 'https://stream.example.com/show/seinfeld',
        title: 'Seinfeld'
      },
      tempFilePath
    );
    expect(afterOverview.season).toBe(3);
    expect(afterOverview.episode).toBe(4);
    expect(afterOverview.episodeLabel).toBe('S3 • E4');
  });
});
