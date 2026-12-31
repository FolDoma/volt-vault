import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';

const isNative = () => Capacitor.isNativePlatform();

let hapticsEnabled = true;

/** Enable or disable all haptic feedback. */
export function setHapticsEnabled(enabled: boolean): void {
  hapticsEnabled = Boolean(enabled);
}

/** Return whether haptic feedback is currently enabled (default true). */
export function isHapticsEnabled(): boolean {
  return hapticsEnabled;
}

/** Light tactile tick for taps, scanning focus, and unlock charge beat */
export function hapticTick(): void {
  if (!hapticsEnabled) return;
  if (isNative()) {
    void Haptics.impact({ style: ImpactStyle.Light }).catch(() => {});
  } else {
    navigator.vibrate?.(6);
  }
}

/** Medium tactile impact for logging a can or deleting a scan */
export function hapticMedium(): void {
  if (!hapticsEnabled) return;
  if (isNative()) {
    void Haptics.impact({ style: ImpactStyle.Medium }).catch(() => {});
  } else {
    navigator.vibrate?.(14);
  }
}

/** Heavy impact for the Beat 2 sticker reveal pop & particle burst */
export function hapticHeavy(): void {
  if (!hapticsEnabled) return;
  if (isNative()) {
    void Haptics.impact({ style: ImpactStyle.Heavy }).catch(() => {});
  } else {
    navigator.vibrate?.(26);
  }
}

/** Celebratory double-pulse for Level Up */
export function hapticLevelUp(): void {
  if (!hapticsEnabled) return;
  if (isNative()) {
    void Haptics.notification({ type: NotificationType.Success }).catch(() => {});
    window.setTimeout(() => {
      if (!hapticsEnabled) return;
      void Haptics.impact({ style: ImpactStyle.Heavy }).catch(() => {});
    }, 115);
  } else {
    navigator.vibrate?.([18, 55, 34]);
  }
}
