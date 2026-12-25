import { useCallback, useMemo } from 'react';

export type HapticStyle = 'light' | 'medium' | 'heavy' | 'selection';
export type HapticNotificationType = 'success' | 'warning' | 'error';
export type NativePlatform = 'ios' | 'android' | 'web';

interface CapacitorHapticsPlugin {
  impact?: (options: { style: 'LIGHT' | 'MEDIUM' | 'HEAVY' }) => Promise<void> | void;
  selectionChanged?: () => Promise<void> | void;
  notification?: (options: { type: 'SUCCESS' | 'WARNING' | 'ERROR' }) => Promise<void> | void;
  vibrate?: (options?: { duration?: number }) => Promise<void> | void;
}

interface CapacitorGlobal {
  isNativePlatform?: () => boolean;
  getPlatform?: () => string;
  Plugins?: {
    Haptics?: CapacitorHapticsPlugin;
    [key: string]: unknown;
  };
}

interface WindowWithCapacitor {
  Capacitor?: CapacitorGlobal;
}

const IMPACT_MAP: Record<Exclude<HapticStyle, 'selection'>, 'LIGHT' | 'MEDIUM' | 'HEAVY'> = {
  light: 'LIGHT',
  medium: 'MEDIUM',
  heavy: 'HEAVY'
};

const NOTIFICATION_MAP: Record<HapticNotificationType, 'SUCCESS' | 'WARNING' | 'ERROR'> = {
  success: 'SUCCESS',
  warning: 'WARNING',
  error: 'ERROR'
};

const WEB_VIBRATE_MS: Record<HapticStyle, number> = {
  selection: 6,
  light: 10,
  medium: 18,
  heavy: 28
};

const WEB_NOTIFICATION_PATTERN: Record<HapticNotificationType, number[]> = {
  success: [10, 40, 12],
  warning: [16, 40, 16],
  error: [24, 50, 24, 50, 24]
};

function getCapacitor(): CapacitorGlobal | undefined {
  if (typeof window === 'undefined') return undefined;
  return (window as unknown as WindowWithCapacitor).Capacitor;
}

/**
 * Returns the active runtime platform: `'ios'`, `'android'`, or `'web'`.
 * Safely degrades to `'web'` in browsers, PWAs, and SSR/Node environments.
 */
export function getNativePlatform(): NativePlatform {
  const cap = getCapacitor();
  if (!cap || typeof cap.getPlatform !== 'function') {
    return 'web';
  }
  try {
    const platform = cap.getPlatform();
    if (platform === 'ios' || platform === 'android') {
      return platform;
    }
    return 'web';
  } catch {
    return 'web';
  }
}

/**
 * Returns `true` only when running inside the native Capacitor iOS or Android shell.
 * Returns `false` in desktop browsers, mobile Safari/Chrome PWAs, and SSR/Node.
 */
export function isCapacitorNative(): boolean {
  const cap = getCapacitor();
  if (!cap) return false;

  if (typeof cap.isNativePlatform === 'function') {
    try {
      return Boolean(cap.isNativePlatform());
    } catch {
      return false;
    }
  }

  const platform = getNativePlatform();
  return platform === 'ios' || platform === 'android';
}

function fallbackWebVibrate(pattern: number | number[]): void {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') {
    return;
  }
  try {
    navigator.vibrate(pattern);
  } catch {
    // Ignore unsupported or blocked vibration calls (e.g. before user gesture)
  }
}

/**
 * Triggers tactile haptic feedback.
 * - Native iOS / Android: routes to `window.Capacitor.Plugins.Haptics` (CoreHaptics / VibrationEffect).
 * - Mobile Web / PWA: degrades cleanly to `navigator.vibrate` or a safe no-op.
 * Never throws and requires zero hard dependency on `@capacitor/*` packages.
 */
export async function triggerHaptic(style: HapticStyle = 'light'): Promise<void> {
  const cap = getCapacitor();
  const haptics = isCapacitorNative() ? cap?.Plugins?.Haptics : undefined;

  if (haptics) {
    try {
      if (style === 'selection') {
        if (typeof haptics.selectionChanged === 'function') {
          await haptics.selectionChanged();
          return;
        }
        if (typeof haptics.impact === 'function') {
          await haptics.impact({ style: 'LIGHT' });
          return;
        }
      } else if (typeof haptics.impact === 'function') {
        await haptics.impact({ style: IMPACT_MAP[style] });
        return;
      }
    } catch {
      // Fall through cleanly if the native plugin call fails
    }
  }

  fallbackWebVibrate(WEB_VIBRATE_MS[style]);
}

/**
 * Triggers a semantic notification haptic (`success`, `warning`, or `error`).
 * Routes to `Haptics.notification` natively, or a subtle vibration pattern on web.
 */
export async function triggerHapticNotification(type: HapticNotificationType): Promise<void> {
  const cap = getCapacitor();
  const haptics = isCapacitorNative() ? cap?.Plugins?.Haptics : undefined;

  if (haptics && typeof haptics.notification === 'function') {
    try {
      await haptics.notification({ type: NOTIFICATION_MAP[type] });
      return;
    } catch {
      // Fall through cleanly
    }
  }

  fallbackWebVibrate(WEB_NOTIFICATION_PATTERN[type]);
}

export interface NativeBridge {
  isNative: boolean;
  platform: NativePlatform;
  triggerHaptic: (style?: HapticStyle) => Promise<void>;
  triggerNotification: (type: HapticNotificationType) => Promise<void>;
}

/**
 * React hook providing memoized access to Capacitor native platform detection
 * and tactile haptic feedback with graceful web PWA fallbacks.
 */
export function useNativeBridge(): NativeBridge {
  const isNative = useMemo(() => isCapacitorNative(), []);
  const platform = useMemo(() => getNativePlatform(), []);

  const haptic = useCallback((style: HapticStyle = 'light') => triggerHaptic(style), []);
  const notification = useCallback(
    (type: HapticNotificationType) => triggerHapticNotification(type),
    []
  );

  return useMemo(
    () => ({
      isNative,
      platform,
      triggerHaptic: haptic,
      triggerNotification: notification
    }),
    [isNative, platform, haptic, notification]
  );
}
