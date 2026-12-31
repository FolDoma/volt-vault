import { Capacitor } from '@capacitor/core';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style } from '@capacitor/status-bar';

const isNative = () => Capacitor.isNativePlatform();

let splashHidden = false;

/**
 * Smoothly fade out the native Android/iOS splash screen once initial app data is ready.
 * Safe no-op on web and idempotent across re-renders.
 */
export async function hideSplashScreen(): Promise<void> {
  if (splashHidden || !isNative()) return;
  splashHidden = true;
  try {
    await SplashScreen.hide({ fadeOutDuration: 220 });
  } catch {
    // Ignore if splash screen is already dismissed or unavailable
  }
}

/**
 * Synchronize native edge-to-edge status bar icon contrast with the active VoltVault theme.
 * In Capacitor StatusBar:
 * - Style.Light renders dark icons (for light theme backgrounds).
 * - Style.Dark renders light icons (for dark theme backgrounds).
 */
export async function syncStatusBarTheme(isLight: boolean, bgHex: string): Promise<void> {
  if (typeof document !== 'undefined' && bgHex) {
    const metaTheme = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', bgHex);
    }
  }

  if (!isNative()) return;

  try {
    await StatusBar.setOverlaysWebView({ overlay: true });
    await StatusBar.setStyle({ style: isLight ? Style.Light : Style.Dark });
  } catch {
    // Ignore on platforms/webviews that do not support StatusBar plugin calls
  }
}
