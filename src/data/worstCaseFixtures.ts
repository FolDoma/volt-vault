import { MONSTER_HU_CATALOG } from './monsterHuCatalog';
import type { ConsumptionLog, DrinkCatalogItem } from '../types/drink';
import { getLocalDateKey } from '../db/vaultDb';

export type DevDatasetMode = 'real' | 'worst' | 'empty' | 'one';

/**
 * Plausible worst-case Hungarian & English Monster dataset (break-ui skill):
 * - Long Hungarian/English flavor names & specialties
 * - 1,284 total scans (999+ stress test) with 1,042 scans on one flavor
 * - High daily caffeine (1,920 mg) & sugar (550 g) to stress gauge & narrow 320px headers
 * - Missing/broken image URL on one entry to verify onError fallback
 */
export const WORST_CASE_CATALOG: DrinkCatalogItem[] = MONSTER_HU_CATALOG.map((drink, i) => {
  if (i === 0) {
    return {
      ...drink,
      name: 'Monster Energy Lando Norris Zero Sugar — Limitált Arany Kiadású Energiaital (500 ml)',
      specialty: 'Limitált Forma-1 Motorsport Különkiadás · Cukormentes Yuzu-Dinnye Formula + Taurin & B-Vitamin Komplex',
      flavorProfile:
        'Különleges, frissítő yuzu-citrus és sárgadinnye ízvilág zéró cukorral, arany limitált dizájndobozban a hazai üzletek polcairól.',
      flavorTags: ['Limitált Arany Kiadás', 'Cukormentes', 'Forma-1 Különkiadás', 'Yuzu & Sárgadinnye']
    };
  }
  if (i === 1) {
    return {
      ...drink,
      name: 'Zéró Cukor Ultra Fantasy Ruby Red Rózsaszín Pomeló & Citrus Ízesítésű',
      specialty: 'Zéró Cukor Ultra · Extra Hosszú Magyar Termékmegnevezés'
    };
  }
  if (i === 2) {
    return {
      ...drink,
      name: 'Nitro', // Very short 1-word name next to ultra-long names
      imageUrl: '/cans/non-existent-broken-image.png' // Tests broken-image fallback
    };
  }
  return drink;
});

export function buildWorstCaseLogs(): ConsumptionLog[] {
  const logs: ConsumptionLog[] = [];
  const now = Date.now();
  const todayKey = getLocalDateKey(new Date(now));

  // 12 cans today (1,920 mg caffeine, 550 g sugar)
  for (let i = 0; i < 12; i++) {
    const d = WORST_CASE_CATALOG[i % 4];
    logs.push({
      id: i + 1,
      drinkId: d.id,
      timestamp: now - i * 1800_000,
      dateKey: todayKey,
      caffeineMg: d.caffeineMg,
      sugarG: d.sugarG,
      xpAwarded: i === 0 ? 350 : 45,
      wasFirstUnlock: i === 0
    });
  }

  // Spread 1,272 more logs across the past 365 days (total 1,284 scans, 365d streak!)
  for (let day = 1; day <= 365; day++) {
    const dt = new Date(now - day * 86_400_000);
    const key = getLocalDateKey(dt);
    const cansThatDay = day <= 178 ? 4 : 3; // ~1,272 logs
    for (let c = 0; c < cansThatDay; c++) {
      const target = c === 0 ? WORST_CASE_CATALOG[0] : WORST_CASE_CATALOG[(day + c) % 10];
      logs.push({
        id: logs.length + 1,
        drinkId: target.id,
        timestamp: dt.getTime() + c * 3600_000,
        dateKey: key,
        caffeineMg: target.caffeineMg,
        sugarG: target.sugarG,
        xpAwarded: 45,
        wasFirstUnlock: false
      });
    }
  }

  return logs;
}

export function buildSingleLog(): ConsumptionLog[] {
  const d = MONSTER_HU_CATALOG[0];
  const now = Date.now();
  return [
    {
      id: 1,
      drinkId: d.id,
      timestamp: now,
      dateKey: getLocalDateKey(new Date(now)),
      caffeineMg: d.caffeineMg,
      sugarG: d.sugarG,
      xpAwarded: 180,
      wasFirstUnlock: true
    }
  ];
}
