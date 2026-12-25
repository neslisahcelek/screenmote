/**
 * ScreenMote — Phase 2 Capacitor iOS & Android Companion Configuration
 *
 * Strictly typed against the Capacitor v6/v7 configuration schema without
 * requiring `@capacitor/cli` to be installed during web/desktop builds.
 *
 * Security & Store Compliance Notes:
 * - `server.cleartext: true` is required solely for connecting to the user's
 *   local RFC1918 LAN ScreenMote PC/Mac companion (HTTP/WebSocket on 192.168.x.x,
 *   10.x.x.x, 172.16–31.x.x). Public internet traffic remains HTTPS-only via
 *   iOS `NSAllowsLocalNetworking` and Android `network_security_config.xml`.
 * - Zero unofficial streaming integrations or third-party ad-blocking logic.
 */

export interface ScreenMoteCapacitorConfig {
  appId: string;
  appName: string;
  webDir: string;
  bundledWebRuntime?: boolean;
  backgroundColor?: string;
  server?: {
    cleartext?: boolean;
    iosScheme?: string;
    androidScheme?: 'http' | 'https';
    allowNavigation?: string[];
  };
  ios?: {
    contentInset?: 'automatic' | 'scrollableAxes' | 'never' | 'always';
    allowsLinkPreview?: boolean;
    scrollEnabled?: boolean;
    preferredContentMode?: 'recommended' | 'mobile' | 'desktop';
    backgroundColor?: string;
    limitsNavigationsToAppBoundDomains?: boolean;
  };
  android?: {
    allowMixedContent?: boolean;
    backgroundColor?: string;
    captureInput?: boolean;
    webContentsDebuggingEnabled?: boolean;
  };
  plugins?: {
    StatusBar?: {
      overlaysWebView?: boolean;
      style?: 'DARK' | 'LIGHT' | 'DEFAULT';
      backgroundColor?: string;
    };
    SplashScreen?: {
      launchShowDuration?: number;
      launchAutoHide?: boolean;
      launchFadeOutDuration?: number;
      backgroundColor?: string;
      androidSplashResourceName?: string;
      androidScaleType?:
        | 'CENTER'
        | 'CENTER_CROP'
        | 'CENTER_INSIDE'
        | 'FIT_CENTER'
        | 'FIT_END'
        | 'FIT_START'
        | 'FIT_XY'
        | 'MATRIX';
      showSpinner?: boolean;
      splashFullScreen?: boolean;
      splashImmersive?: boolean;
    };
    Haptics?: {
      enabled?: boolean;
    };
  };
}

const config: ScreenMoteCapacitorConfig = {
  appId: 'com.screenmote.app',
  appName: 'ScreenMote',
  webDir: 'dist/client',
  backgroundColor: '#131519',
  server: {
    // Required for local RFC1918 LAN HTTP & WebSocket (ws://) pairing with ScreenMote PC/Mac
    cleartext: true,
    iosScheme: 'capacitor',
    // Android WebView requires http scheme or mixed content when opening local ws:// LAN sockets
    androidScheme: 'http',
    allowNavigation: [
      'localhost',
      '127.0.0.1',
      '*.local',
      '192.168.*.*',
      '10.*.*.*',
      '172.16.*.*',
      '172.17.*.*',
      '172.18.*.*',
      '172.19.*.*',
      '172.20.*.*',
      '172.21.*.*',
      '172.22.*.*',
      '172.23.*.*',
      '172.24.*.*',
      '172.25.*.*',
      '172.26.*.*',
      '172.27.*.*',
      '172.28.*.*',
      '172.29.*.*',
      '172.30.*.*',
      '172.31.*.*'
    ]
  },
  ios: {
    contentInset: 'always',
    allowsLinkPreview: false,
    scrollEnabled: true,
    preferredContentMode: 'mobile',
    backgroundColor: '#131519'
  },
  android: {
    allowMixedContent: true,
    backgroundColor: '#131519',
    captureInput: true,
    webContentsDebuggingEnabled: false
  },
  plugins: {
    StatusBar: {
      overlaysWebView: true,
      style: 'DARK',
      backgroundColor: '#131519'
    },
    SplashScreen: {
      launchShowDuration: 1200,
      launchAutoHide: true,
      launchFadeOutDuration: 250,
      backgroundColor: '#131519',
      androidSplashResourceName: 'splash',
      androidScaleType: 'CENTER_CROP',
      showSpinner: false,
      splashFullScreen: true,
      splashImmersive: true
    },
    Haptics: {
      enabled: true
    }
  }
};

export default config;
