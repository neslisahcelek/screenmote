import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LOCALE,
  TRANSLATIONS,
  getLocalizedPlayerStatus,
  getLocalizedSectionTitle,
  normalizeLocale,
  translate
} from '../shared/i18n.js';

describe('ScreenMote i18n Module', () => {
  it('maintains 100% key parity between English and Turkish dictionaries', () => {
    const enKeys = Object.keys(TRANSLATIONS.en).sort();
    const trKeys = Object.keys(TRANSLATIONS.tr).sort();
    expect(trKeys).toEqual(enKeys);
  });

  it('defaults to English for international locales and detects Turkish', () => {
    expect(DEFAULT_LOCALE).toBe('en');
    expect(normalizeLocale('en-US')).toBe('en');
    expect(normalizeLocale('de-DE')).toBe('en');
    expect(normalizeLocale(undefined)).toBe('en');
    expect(normalizeLocale('tr-TR')).toBe('tr');
    expect(normalizeLocale('tr')).toBe('tr');
  });

  it('interpolates parameters cleanly in both locales', () => {
    expect(translate('en', 'tvRemotesConnected', { count: 2 })).toBe('2 Remote Connected');
    expect(translate('tr', 'tvRemotesConnected', { count: 2 })).toBe('2 Kumanda Bağlı');
  });

  it('translates section titles and player statuses', () => {
    expect(getLocalizedSectionTitle('en', 'platform', 'Fallback')).toBe('Streaming Platforms');
    expect(getLocalizedSectionTitle('tr', 'platform', 'Fallback')).toBe('Platformlar');
    expect(getLocalizedPlayerStatus('en', 'playing')).toBe('Playing');
    expect(getLocalizedPlayerStatus('tr', 'playing')).toBe('Oynatılıyor');
  });
});
