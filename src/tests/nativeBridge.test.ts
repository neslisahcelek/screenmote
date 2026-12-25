import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  getNativePlatform,
  isCapacitorNative,
  triggerHaptic,
  triggerHapticNotification
} from '../client/hooks/useNativeBridge.js';

describe('useNativeBridge — Capacitor Detection & Haptics Fallback', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('detects plain web / Node environment when window.Capacitor is absent', () => {
    vi.stubGlobal('window', {});
    expect(isCapacitorNative()).toBe(false);
    expect(getNativePlatform()).toBe('web');
  });

  it('detects native iOS and Android via window.Capacitor', () => {
    vi.stubGlobal('window', {
      Capacitor: {
        isNativePlatform: () => true,
        getPlatform: () => 'ios'
      }
    });
    expect(isCapacitorNative()).toBe(true);
    expect(getNativePlatform()).toBe('ios');

    vi.stubGlobal('window', {
      Capacitor: {
        isNativePlatform: () => true,
        getPlatform: () => 'android'
      }
    });
    expect(isCapacitorNative()).toBe(true);
    expect(getNativePlatform()).toBe('android');
  });

  it('treats Capacitor web platform as non-native', () => {
    vi.stubGlobal('window', {
      Capacitor: {
        isNativePlatform: () => false,
        getPlatform: () => 'web'
      }
    });
    expect(isCapacitorNative()).toBe(false);
    expect(getNativePlatform()).toBe('web');
  });

  it('falls back to getPlatform when isNativePlatform is unavailable', () => {
    vi.stubGlobal('window', {
      Capacitor: {
        getPlatform: () => 'ios'
      }
    });
    expect(isCapacitorNative()).toBe(true);
    expect(getNativePlatform()).toBe('ios');
  });

  it('invokes Capacitor Haptics.impact for light, medium, and heavy styles on native', async () => {
    const impact = vi.fn().mockResolvedValue(undefined);
    const selectionChanged = vi.fn().mockResolvedValue(undefined);
    const vibrate = vi.fn();

    vi.stubGlobal('window', {
      Capacitor: {
        isNativePlatform: () => true,
        getPlatform: () => 'ios',
        Plugins: {
          Haptics: { impact, selectionChanged }
        }
      }
    });
    vi.stubGlobal('navigator', { vibrate });

    await triggerHaptic('light');
    await triggerHaptic('medium');
    await triggerHaptic('heavy');

    expect(impact).toHaveBeenNthCalledWith(1, { style: 'LIGHT' });
    expect(impact).toHaveBeenNthCalledWith(2, { style: 'MEDIUM' });
    expect(impact).toHaveBeenNthCalledWith(3, { style: 'HEAVY' });
    expect(selectionChanged).not.toHaveBeenCalled();
    expect(vibrate).not.toHaveBeenCalled();
  });

  it('invokes Capacitor Haptics.selectionChanged for selection style on native', async () => {
    const impact = vi.fn().mockResolvedValue(undefined);
    const selectionChanged = vi.fn().mockResolvedValue(undefined);

    vi.stubGlobal('window', {
      Capacitor: {
        isNativePlatform: () => true,
        getPlatform: () => 'ios',
        Plugins: {
          Haptics: { impact, selectionChanged }
        }
      }
    });

    await triggerHaptic('selection');
    expect(selectionChanged).toHaveBeenCalledTimes(1);
    expect(impact).not.toHaveBeenCalled();
  });

  it('invokes Capacitor Haptics.notification for semantic feedback on native', async () => {
    const notification = vi.fn().mockResolvedValue(undefined);

    vi.stubGlobal('window', {
      Capacitor: {
        isNativePlatform: () => true,
        getPlatform: () => 'android',
        Plugins: {
          Haptics: { notification }
        }
      }
    });

    await triggerHapticNotification('success');
    await triggerHapticNotification('warning');
    await triggerHapticNotification('error');

    expect(notification).toHaveBeenNthCalledWith(1, { type: 'SUCCESS' });
    expect(notification).toHaveBeenNthCalledWith(2, { type: 'WARNING' });
    expect(notification).toHaveBeenNthCalledWith(3, { type: 'ERROR' });
  });

  it('falls back cleanly to navigator.vibrate in mobile web PWA', async () => {
    const vibrate = vi.fn().mockReturnValue(true);
    vi.stubGlobal('window', {});
    vi.stubGlobal('navigator', { vibrate });

    await triggerHaptic('selection');
    await triggerHaptic('light');
    await triggerHaptic('medium');
    await triggerHaptic('heavy');
    await triggerHapticNotification('success');

    expect(vibrate).toHaveBeenNthCalledWith(1, 6);
    expect(vibrate).toHaveBeenNthCalledWith(2, 10);
    expect(vibrate).toHaveBeenNthCalledWith(3, 18);
    expect(vibrate).toHaveBeenNthCalledWith(4, 28);
    expect(vibrate).toHaveBeenNthCalledWith(5, [10, 40, 12]);
  });

  it('degrades to a safe no-op when neither Capacitor nor navigator.vibrate is available', async () => {
    vi.stubGlobal('window', {});
    vi.stubGlobal('navigator', {});

    await expect(triggerHaptic('medium')).resolves.toBeUndefined();
    await expect(triggerHapticNotification('error')).resolves.toBeUndefined();
  });

  it('recovers gracefully if Capacitor Haptics throws an error', async () => {
    const impact = vi.fn().mockRejectedValue(new Error('Haptics engine unavailable'));
    const vibrate = vi.fn();

    vi.stubGlobal('window', {
      Capacitor: {
        isNativePlatform: () => true,
        getPlatform: () => 'android',
        Plugins: {
          Haptics: { impact }
        }
      }
    });
    vi.stubGlobal('navigator', { vibrate });

    await expect(triggerHaptic('heavy')).resolves.toBeUndefined();
    expect(impact).toHaveBeenCalledWith({ style: 'HEAVY' });
    expect(vibrate).toHaveBeenCalledWith(28);
  });
});
