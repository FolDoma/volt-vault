import type {
  BadgeItem,
  ConsumptionLog,
  DrinkCatalogItem,
  MasteryTier,
  UnlockedDrinkState
} from '../types/drink';
import { getLocalDateKey } from '../db/vaultDb';

export const MASTERY_THRESHOLDS: Record<MasteryTier, number> = {
  standard: 1,
  chrome: 3,
  gold: 8,
  holo: 15
};

export function getMasteryForCount(count: number): {
  mastery: MasteryTier;
  nextMasteryTarget: number | null;
} {
  if (count >= MASTERY_THRESHOLDS.holo) return { mastery: 'holo', nextMasteryTarget: null };
  if (count >= MASTERY_THRESHOLDS.gold) return { mastery: 'gold', nextMasteryTarget: MASTERY_THRESHOLDS.holo };
  if (count >= MASTERY_THRESHOLDS.chrome) return { mastery: 'chrome', nextMasteryTarget: MASTERY_THRESHOLDS.gold };
  return { mastery: 'standard', nextMasteryTarget: MASTERY_THRESHOLDS.chrome };
}

export function buildUnlockedMap(
  catalog: DrinkCatalogItem[],
  logs: ConsumptionLog[]
): UnlockedDrinkState[] {
  const byDrink = new Map<string, ConsumptionLog[]>();
  for (const log of logs) {
    const arr = byDrink.get(log.drinkId) ?? [];
    arr.push(log);
    byDrink.set(log.drinkId, arr);
  }

  return catalog.map((drink) => {
    const drinkLogs = byDrink.get(drink.id) ?? [];
    const count = drinkLogs.length;
    const sorted = [...drinkLogs].sort((a, b) => a.timestamp - b.timestamp);
    const { mastery, nextMasteryTarget } = getMasteryForCount(count);
    return {
      drink,
      unlocked: count > 0,
      count,
      firstUnlockedAt: sorted[0]?.timestamp,
      lastDrankAt: sorted[sorted.length - 1]?.timestamp,
      mastery,
      nextMasteryTarget
    };
  });
}

export function computeXpAndLevel(logs: ConsumptionLog[]): {
  totalXp: number;
  level: number;
  xpInCurrentLevel: number;
  xpForNextLevel: number;
  rankTitle: string;
} {
  const totalXp = logs.reduce((acc, l) => acc + (l.xpAwarded || 45), 0);
  const xpPerLevel = 300;
  const level = Math.floor(totalXp / xpPerLevel) + 1;
  const xpInCurrentLevel = totalXp % xpPerLevel;

  const rankTitle =
    level >= 20
      ? 'Apex Legend'
      : level >= 15
        ? 'Can Sommelier'
        : level >= 10
          ? 'Foil Connoisseur'
          : level >= 6
            ? 'Voltage Collector'
            : level >= 3
              ? 'Vault Hunter'
              : 'Novice Sipper';

  return {
    totalXp,
    level,
    xpInCurrentLevel,
    xpForNextLevel: xpPerLevel,
    rankTitle
  };
}

export function computeStreak(logs: ConsumptionLog[]): {
  currentStreak: number;
  longestStreak: number;
} {
  if (!logs.length) return { currentStreak: 0, longestStreak: 0 };
  const uniqueDays = Array.from(new Set(logs.map((l) => l.dateKey))).sort();

  // Compute longest streak
  let longest = 1;
  let run = 1;
  for (let i = 1; i < uniqueDays.length; i++) {
    const prev = new Date(uniqueDays[i - 1] + 'T00:00:00');
    const curr = new Date(uniqueDays[i] + 'T00:00:00');
    const diffDays = Math.round((curr.getTime() - prev.getTime()) / 86400000);
    if (diffDays === 1) {
      run += 1;
      if (run > longest) longest = run;
    } else if (diffDays > 1) {
      run = 1;
    }
  }

  // Compute current streak ending today or yesterday
  const todayKey = getLocalDateKey(new Date());
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayKey = getLocalDateKey(yesterday);

  const daySet = new Set(uniqueDays);
  let anchor: Date | null = null;
  if (daySet.has(todayKey)) anchor = new Date(todayKey + 'T00:00:00');
  else if (daySet.has(yesterdayKey)) anchor = new Date(yesterdayKey + 'T00:00:00');

  let current = 0;
  if (anchor) {
    while (daySet.has(getLocalDateKey(anchor))) {
      current += 1;
      anchor.setDate(anchor.getDate() - 1);
    }
  }

  return { currentStreak: current, longestStreak: longest };
}

export function computeBadges(
  unlockedStates: UnlockedDrinkState[],
  logs: ConsumptionLog[]
): BadgeItem[] {
  const totalScans = logs.length;
  const { longestStreak } = computeStreak(logs);

  // Set Completion counters
  const setProgress = (brand: string, series: string) => {
    const set = unlockedStates.filter((s) => s.drink.brand === brand && s.drink.series === series);
    const done = set.filter((s) => s.unlocked).length;
    return { done, total: Math.max(set.length, 1) };
  };

  const monsterCore = setProgress('monster', 'Core');
  const monsterUltra = setProgress('monster', 'Ultra');
  const hellClassic = setProgress('hell', 'Classic');
  const redbullEditions = setProgress('redbull', 'Editions');

  // Zero Hero: 5 sugar-free cans logged in a row
  const drinkMap = new Map(unlockedStates.map((u) => [u.drink.id, u.drink]));
  const chronological = [...logs].sort((a, b) => a.timestamp - b.timestamp);
  let zeroRun = 0;
  let maxZeroRun = 0;
  for (const log of chronological) {
    const drink = drinkMap.get(log.drinkId);
    const isZero = drink ? drink.zeroSugar : log.sugarG === 0;
    if (isZero) {
      zeroRun += 1;
      if (zeroRun > maxZeroRun) maxZeroRun = zeroRun;
    } else {
      zeroRun = 0;
    }
  }

  // Night Owl: scan between 00:00 and 04:00 local time
  const nightScans = logs.filter((l) => {
    const h = new Date(l.timestamp).getHours();
    return h >= 0 && h < 4;
  }).length;

  // Brand Explorer: at least 1 unlocked can from all 3 brands
  const brandsUnlocked = new Set(
    unlockedStates.filter((u) => u.unlocked).map((u) => u.drink.brand)
  );
  const coreBrands = ['monster', 'hell', 'redbull'];
  const brandsCount = coreBrands.filter((b) => brandsUnlocked.has(b as never)).length;

  return [
    // Set Completion Badges
    {
      id: 'set-monster-core',
      title: 'Monster Core Complete',
      description: 'Unlock every Monster Core flavor.',
      icon: 'claw',
      category: 'set',
      tier: 'gold',
      unlocked: monsterCore.done >= monsterCore.total,
      current: monsterCore.done,
      target: monsterCore.total,
      progressText: `${monsterCore.done}/${monsterCore.total}`
    },
    {
      id: 'set-monster-ultra',
      title: 'All Monster Ultra',
      description: 'Collect every Monster Ultra zero-sugar can.',
      icon: 'snowflake',
      category: 'set',
      tier: 'holo',
      unlocked: monsterUltra.done >= monsterUltra.total,
      current: monsterUltra.done,
      target: monsterUltra.total,
      progressText: `${monsterUltra.done}/${monsterUltra.total}`
    },
    {
      id: 'set-hell-classic',
      title: 'HELL Classic Complete',
      description: 'Unlock the entire HELL Classic lineup.',
      icon: 'flame',
      category: 'set',
      tier: 'gold',
      unlocked: hellClassic.done >= hellClassic.total,
      current: hellClassic.done,
      target: hellClassic.total,
      progressText: `${hellClassic.done}/${hellClassic.total}`
    },
    {
      id: 'set-redbull-editions',
      title: 'Red Bull Editions',
      description: 'Collect all permanent Red Bull Editions.',
      icon: 'award',
      category: 'set',
      tier: 'holo',
      unlocked: redbullEditions.done >= redbullEditions.total,
      current: redbullEditions.done,
      target: redbullEditions.total,
      progressText: `${redbullEditions.done}/${redbullEditions.total}`
    },
    // Habits & Milestones
    {
      id: 'first-scan',
      title: 'First Scan',
      description: 'Scan and unlock your very first can.',
      icon: 'zap',
      category: 'milestone',
      tier: 'silver',
      unlocked: totalScans >= 1,
      current: Math.min(totalScans, 1),
      target: 1,
      progressText: `${Math.min(totalScans, 1)}/1`
    },
    {
      id: 'streak-7',
      title: '7-Day Streak',
      description: 'Log cans on 7 consecutive days.',
      icon: 'flame',
      category: 'milestone',
      tier: 'gold',
      unlocked: longestStreak >= 7,
      current: Math.min(longestStreak, 7),
      target: 7,
      progressText: `${Math.min(longestStreak, 7)}/7`
    },
    {
      id: 'zero-hero',
      title: 'Zero Hero',
      description: 'Log 5 sugar-free cans in a row.',
      icon: 'shield',
      category: 'milestone',
      tier: 'silver',
      unlocked: maxZeroRun >= 5,
      current: Math.min(maxZeroRun, 5),
      target: 5,
      progressText: `${Math.min(maxZeroRun, 5)}/5`
    },
    {
      id: 'night-owl',
      title: 'Night Owl',
      description: 'Scan a can between 00:00 and 04:00.',
      icon: 'moon',
      category: 'milestone',
      tier: 'silver',
      unlocked: nightScans >= 1,
      current: Math.min(nightScans, 1),
      target: 1,
      progressText: `${Math.min(nightScans, 1)}/1`
    },
    {
      id: 'brand-explorer',
      title: 'Brand Explorer',
      description: 'Unlock at least 1 can from Monster, HELL, and Red Bull.',
      icon: 'compass',
      category: 'milestone',
      tier: 'gold',
      unlocked: brandsCount >= 3,
      current: brandsCount,
      target: 3,
      progressText: `${brandsCount}/3`
    },
    {
      id: 'century-club',
      title: 'Century Club',
      description: 'Reach 100 total logged scans.',
      icon: 'trophy',
      category: 'milestone',
      tier: 'holo',
      unlocked: totalScans >= 100,
      current: Math.min(totalScans, 100),
      target: 100,
      progressText: `${Math.min(totalScans, 100)}/100`
    }
  ];
}
