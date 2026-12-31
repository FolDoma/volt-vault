import type { ConsumptionLog } from '../types/drink';

export const CAFFEINE_HALF_LIFE_HOURS = 5;
export const ABSORPTION_RAMP_HOURS = 0.5; // ~30 min smooth absorption ramp
export const SLEEP_SAFE_THRESHOLD_MG = 50;

export interface CaffeineCurvePoint {
  /** Offset in hours relative to now (-4 .. +12) */
  offsetHours: number;
  timestamp: number;
  mg: number;
}

export interface ActiveCaffeineSummary {
  nowMg: number;
  peakMg: number;
  sleepSafeLabel: string;
  isSleepSafeNow: boolean;
  points: CaffeineCurvePoint[];
}

/**
 * Estimates active caffeine (mg) at targetMs from all logs in the preceding 24h:
 *   C(t) = sum( C_i * smoothRamp(dt_i / 0.5h) * 0.5^(max(0, dt_i - 0.5h) / 5h) )
 */
export function computeCaffeineAtTime(logs: ConsumptionLog[], targetMs: number): number {
  let total = 0;
  for (const log of logs) {
    if (!log.caffeineMg || log.caffeineMg <= 0) continue;
    const dtHours = (targetMs - log.timestamp) / 3_600_000;
    if (dtHours < 0 || dtHours > 36) continue;

    let factor: number;
    if (dtHours < ABSORPTION_RAMP_HOURS) {
      const u = dtHours / ABSORPTION_RAMP_HOURS;
      // Smoothstep absorption ramp
      factor = u * u * (3 - 2 * u);
    } else {
      factor = Math.pow(0.5, (dtHours - ABSORPTION_RAMP_HOURS) / CAFFEINE_HALF_LIFE_HOURS);
    }
    total += log.caffeineMg * factor;
  }
  return total;
}

export function computeActiveCaffeineCurve(
  logs: ConsumptionLog[],
  nowMs = Date.now()
): ActiveCaffeineSummary {
  // Filter logs within 36h window for fast evaluation across [-4h, +12h]
  const recent = logs.filter(
    (l) => l.caffeineMg > 0 && nowMs - l.timestamp <= 36 * 3_600_000 && l.timestamp <= nowMs + 60_000
  );

  const points: CaffeineCurvePoint[] = [];
  let peakMg = SLEEP_SAFE_THRESHOLD_MG * 1.4;

  // Sample every 15 minutes from -4h to +12h (65 points)
  for (let step = -16; step <= 48; step++) {
    const offsetHours = step * 0.25;
    const ts = nowMs + offsetHours * 3_600_000;
    const mg = computeCaffeineAtTime(recent, ts);
    if (mg > peakMg) peakMg = mg;
    points.push({ offsetHours, timestamp: ts, mg });
  }

  const nowMg = Math.round(computeCaffeineAtTime(recent, nowMs));
  const isSleepSafeNow = nowMg < SLEEP_SAFE_THRESHOLD_MG;

  let sleepSafeLabel = 'Sleep-Safe Now';
  if (!isSleepSafeNow) {
    // Search forward in 10-minute increments up to 24 hours
    let foundTs: number | null = null;
    for (let mins = 10; mins <= 24 * 60; mins += 10) {
      const ts = nowMs + mins * 60_000;
      if (computeCaffeineAtTime(recent, ts) < SLEEP_SAFE_THRESHOLD_MG) {
        foundTs = ts;
        break;
      }
    }
    if (foundTs !== null) {
      const d = new Date(foundTs);
      const nowDate = new Date(nowMs);
      const timeStr = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const isTomorrow = d.getDate() !== nowDate.getDate();
      sleepSafeLabel = isTomorrow ? `Tomorrow ${timeStr}` : timeStr;
    } else {
      sleepSafeLabel = '24h+';
    }
  }

  return {
    nowMg,
    peakMg,
    sleepSafeLabel,
    isSleepSafeNow,
    points
  };
}
