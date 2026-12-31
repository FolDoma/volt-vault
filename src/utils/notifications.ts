import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import type { ConsumptionLog, UserSettings } from '../types/drink';
import { getLocalDateKey } from '../db/vaultDb';
import {
  SLEEP_SAFE_THRESHOLD_MG,
  computeActiveCaffeineCurve,
  computeCaffeineAtTime
} from './caffeineCurve';

export const SLEEP_SAFE_ID = 4101;
export const STREAK_SAVER_ID = 4102;

const DEFAULT_REMINDER_TIME = '20:30';

function parseReminderTime(raw?: string): { hours: number; minutes: number } {
  const value = raw ?? DEFAULT_REMINDER_TIME;
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) {
    return { hours: 20, minutes: 30 };
  }
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (
    !Number.isInteger(hours) ||
    !Number.isInteger(minutes) ||
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59
  ) {
    return { hours: 20, minutes: 30 };
  }
  return { hours, minutes };
}

function findSleepSafeTimestamp(logs: ConsumptionLog[], nowMs: number): number | null {
  const recent = logs.filter(
    (l) =>
      l.caffeineMg > 0 &&
      nowMs - l.timestamp <= 36 * 3_600_000 &&
      l.timestamp <= nowMs + 60_000
  );
  for (let mins = 10; mins <= 24 * 60; mins += 10) {
    const ts = nowMs + mins * 60_000;
    if (computeCaffeineAtTime(recent, ts) < SLEEP_SAFE_THRESHOLD_MG) {
      return ts;
    }
  }
  return null;
}

/**
 * Requests local notification permissions.
 * Must ONLY be called when the user explicitly enables notifications in Settings.
 */
export async function requestNotificationPermission(): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) {
    return true;
  }
  try {
    const current = await LocalNotifications.checkPermissions();
    if (current.display === 'granted') {
      return true;
    }
    const requested = await LocalNotifications.requestPermissions();
    return requested.display === 'granted';
  } catch {
    return false;
  }
}

/**
 * Cancels all VoltVault smart local notifications.
 */
export async function cancelAllVoltNotifications(): Promise<void> {
  if (!Capacitor.isNativePlatform()) {
    return;
  }
  try {
    await LocalNotifications.cancel({
      notifications: [{ id: SLEEP_SAFE_ID }, { id: STREAK_SAVER_ID }]
    });
  } catch {
    // Ignore native cancellation errors
  }
}

export interface SyncSmartNotificationsParams {
  logs: ConsumptionLog[];
  settings: UserSettings;
  currentStreak: number;
}

/**
 * Synchronizes VoltVault's Sleep-Safe Alert and Evening Streak Saver local notifications.
 * Safe no-op on web. Never prompts for permissions automatically.
 */
export async function syncSmartNotifications({
  logs,
  settings,
  currentStreak
}: SyncSmartNotificationsParams): Promise<void> {
  if (!Capacitor.isNativePlatform()) {
    return;
  }

  if (!settings.notificationsEnabled) {
    await cancelAllVoltNotifications();
    return;
  }

  try {
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') {
      return;
    }

    const nowMs = Date.now();

    // 1. Sleep-Safe Alert (SLEEP_SAFE_ID)
    await LocalNotifications.cancel({
      notifications: [{ id: SLEEP_SAFE_ID }]
    });

    if (settings.sleepSafeAlertEnabled !== false) {
      const curve = computeActiveCaffeineCurve(logs, nowMs);
      if (curve.nowMg >= SLEEP_SAFE_THRESHOLD_MG) {
        const sleepSafeAt = findSleepSafeTimestamp(logs, nowMs);
        if (sleepSafeAt !== null && sleepSafeAt > nowMs + 60_000) {
          await LocalNotifications.schedule({
            notifications: [
              {
                id: SLEEP_SAFE_ID,
                title: 'Sleep-Safe Now',
                body: "Caffeine cleared — you're sleep-safe now.",
                schedule: { at: new Date(sleepSafeAt), allowWhileIdle: true }
              }
            ]
          });
        }
      }
    }

    // 2. Evening Streak Saver (STREAK_SAVER_ID)
    await LocalNotifications.cancel({
      notifications: [{ id: STREAK_SAVER_ID }]
    });

    if (settings.streakReminderEnabled !== false && currentStreak > 0) {
      const { hours, minutes } = parseReminderTime(settings.streakReminderTime);
      const nowDate = new Date(nowMs);
      const todayKey = getLocalDateKey(nowDate);
      const loggedToday = logs.some((l) => l.dateKey === todayKey);

      const target = new Date(nowDate);
      target.setHours(hours, minutes, 0, 0);
      if (loggedToday || target.getTime() <= nowMs) {
        target.setDate(target.getDate() + 1);
      }

      await LocalNotifications.schedule({
        notifications: [
          {
            id: STREAK_SAVER_ID,
            title: 'Protect Your Streak',
            body: `${currentStreak}-day streak active — log a scan before midnight to keep it alive.`,
            schedule: { at: target, allowWhileIdle: true }
          }
        ]
      });
    }
  } catch {
    // Never crash app on local notification plugin errors
  }
}
