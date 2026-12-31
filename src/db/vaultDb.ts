import Dexie, { type Table } from 'dexie';
import type {
  ConsumptionLog,
  CustomBarcodeLink,
  DrinkCatalogItem,
  UserSettings
} from '../types/drink';
import { MONSTER_HU_CATALOG } from '../data/monsterHuCatalog';
import { HELL_CATALOG } from '../data/hellCatalog';
import { REDBULL_CATALOG } from '../data/redbullCatalog';
import { loadHuntList, saveHuntList } from '../utils/huntList';

export const BASE_CATALOG: DrinkCatalogItem[] = [
  ...MONSTER_HU_CATALOG,
  ...HELL_CATALOG,
  ...REDBULL_CATALOG
];

class VoltVaultDB extends Dexie {
  logs!: Table<ConsumptionLog, number>;
  customDrinks!: Table<DrinkCatalogItem, string>;
  barcodeLinks!: Table<CustomBarcodeLink, string>;
  settings!: Table<UserSettings, string>;

  constructor() {
    super('VoltVaultDB');
    this.version(1).stores({
      logs: '++id, drinkId, dateKey, timestamp',
      customDrinks: 'id, brand, series',
      barcodeLinks: 'barcode, drinkId',
      settings: 'id'
    });
  }
}

export const db = new VoltVaultDB();

export const DEFAULT_SETTINGS: UserSettings = {
  id: 'settings',
  theme: 'og-green',
  dailyCaffeineLimitMg: 400,
  dailySugarLimitG: 50,
  dynamicAccentEnabled: true,
  animatedBackgrounds: true,
  soundEnabled: true,
  hapticsEnabled: true,
  notificationsEnabled: false,
  sleepSafeAlertEnabled: true,
  streakReminderEnabled: true,
  streakReminderTime: '20:30',
  onboardingCompleted: false
};

export function getLocalDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export async function getSettings(): Promise<UserSettings> {
  const existing = await db.settings.get('settings');
  if (existing) {
    return { ...DEFAULT_SETTINGS, ...existing, id: 'settings' };
  }
  await db.settings.put(DEFAULT_SETTINGS);
  return DEFAULT_SETTINGS;
}

export async function updateSettings(patch: Partial<UserSettings>): Promise<UserSettings> {
  const current = await getSettings();
  const next: UserSettings = { ...current, ...patch, id: 'settings' };
  await db.settings.put(next);
  return next;
}

export async function getFullCatalog(): Promise<DrinkCatalogItem[]> {
  const custom = await db.customDrinks.toArray();
  return [...BASE_CATALOG, ...custom];
}

export function normalizeBarcode(raw: string): string {
  return raw.replace(/\s+/g, '').trim();
}

export async function findDrinkByBarcode(barcode: string): Promise<DrinkCatalogItem | null> {
  const clean = normalizeBarcode(barcode);
  if (!clean) return null;

  // Candidate variants to handle leading-zero EAN-13 / UPC-A / EAN-8 normalization cleanly
  const candidates = new Set<string>([clean]);
  if (clean.length === 13 && clean.startsWith('0')) candidates.add(clean.slice(1));
  if (clean.length === 12) candidates.add(`0${clean}`);

  const catalog = await getFullCatalog();

  // 1. User-bound local overrides ALWAYS take priority (makes "Wrong flavor?" rebinding permanent)
  for (const cand of candidates) {
    const link = await db.barcodeLinks.get(cand);
    if (link) {
      const target = catalog.find((d) => d.id === link.drinkId);
      if (target) return target;
    }
  }

  // 2. Built-in verified HU/EU multi-barcode array lookup
  const direct = catalog.find((d) =>
    d.barcodes.some((b) => candidates.has(normalizeBarcode(b)))
  );
  return direct ?? null;
}

export async function linkBarcodeToDrink(barcode: string, drinkId: string): Promise<void> {
  const clean = normalizeBarcode(barcode);
  if (!clean) return;
  await db.barcodeLinks.put({
    barcode: clean,
    drinkId,
    createdAt: Date.now()
  });
}

export async function getAllBarcodeLinks(): Promise<CustomBarcodeLink[]> {
  const links = await db.barcodeLinks.toArray();
  return links.sort((a, b) => b.createdAt - a.createdAt);
}

export async function deleteBarcodeLink(barcode: string): Promise<void> {
  const clean = normalizeBarcode(barcode);
  if (clean) {
    await db.barcodeLinks.delete(clean);
  }
  if (barcode && barcode !== clean) {
    await db.barcodeLinks.delete(barcode);
  }
}

export async function updateBarcodeLink(barcode: string, drinkId: string): Promise<void> {
  const clean = normalizeBarcode(barcode) || barcode;
  if (!clean || !drinkId) return;
  const existing = await db.barcodeLinks.get(clean);
  await db.barcodeLinks.put({
    barcode: clean,
    drinkId,
    createdAt: existing?.createdAt ?? Date.now()
  });
}

export async function estimateStorageBytes(): Promise<number> {
  const [logs, customDrinks, barcodeLinks, settings] = await Promise.all([
    db.logs.toArray(),
    db.customDrinks.toArray(),
    db.barcodeLinks.toArray(),
    getSettings()
  ]);
  const huntList = loadHuntList();
  const serialized = JSON.stringify({
    logs,
    customDrinks,
    barcodeLinks,
    settings,
    huntList
  });
  return new TextEncoder().encode(serialized).length;
}

export async function reassignScannedLog(
  logId: number | undefined,
  barcode: string | undefined,
  newDrink: DrinkCatalogItem
): Promise<ConsumptionLog> {
  if (barcode) {
    await linkBarcodeToDrink(barcode, newDrink.id);
  }
  if (logId !== undefined) {
    await db.logs.delete(logId);
  }
  return logDrinkConsumption(newDrink, barcode);
}

export async function addCustomDrink(drink: DrinkCatalogItem): Promise<void> {
  await db.customDrinks.put(drink);
}

export async function logDrinkConsumption(
  drink: DrinkCatalogItem,
  scannedBarcode?: string,
  customDateKey?: string
): Promise<ConsumptionLog> {
  const priorCount = await db.logs.where('drinkId').equals(drink.id).count();
  const wasFirstUnlock = priorCount === 0;
  const rarityBonus =
    drink.rarity === 'Legendary'
      ? 200
      : drink.rarity === 'Epic'
        ? 120
        : drink.rarity === 'Rare'
          ? 80
          : drink.rarity === 'Uncommon'
            ? 50
            : 30;
  const xpAwarded = wasFirstUnlock ? 150 + rarityBonus : 45;

  const todayKey = getLocalDateKey();
  const effectiveDateKey = customDateKey || todayKey;
  const isBackdated = Boolean(customDateKey && customDateKey !== todayKey);
  const timestamp = isBackdated
    ? new Date(`${effectiveDateKey}T12:00:00`).getTime()
    : Date.now();

  const entry: ConsumptionLog = {
    drinkId: drink.id,
    scannedBarcode,
    timestamp,
    dateKey: effectiveDateKey,
    caffeineMg: drink.caffeineMg,
    sugarG: drink.sugarG,
    xpAwarded,
    wasFirstUnlock
  };

  const id = await db.logs.add(entry);
  return { ...entry, id };
}

export async function deleteConsumptionLog(id: number): Promise<void> {
  await db.logs.delete(id);
}

export async function restoreConsumptionLog(entry: ConsumptionLog): Promise<number> {
  return db.logs.put(entry);
}

export async function exportVaultBackup(): Promise<string> {
  const [logs, customDrinks, barcodeLinks, settings] = await Promise.all([
    db.logs.toArray(),
    db.customDrinks.toArray(),
    db.barcodeLinks.toArray(),
    getSettings()
  ]);
  const huntList = loadHuntList();
  return JSON.stringify(
    {
      app: 'VoltVault',
      version: 1,
      exportedAt: new Date().toISOString(),
      settings,
      logs,
      customDrinks,
      barcodeLinks,
      huntList
    },
    null,
    2
  );
}

export interface VaultBackupValidation {
  logsCount: number;
  customBarcodesCount: number;
  exportedAt?: string;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function validateVaultBackup(rawJson: string): VaultBackupValidation {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('File is not valid JSON.');
  }

  if (!isPlainObject(parsed)) {
    throw new Error('Invalid VoltVault backup structure.');
  }
  if (parsed.app !== 'VoltVault') {
    throw new Error('Not a VoltVault backup file (missing VoltVault header).');
  }
  if (typeof parsed.version !== 'number' || !Number.isFinite(parsed.version) || parsed.version < 1) {
    throw new Error('Unsupported or missing backup version.');
  }
  if (!Array.isArray(parsed.logs)) {
    throw new Error('Backup is missing a valid logs array.');
  }

  for (const entry of parsed.logs) {
    if (
      !isPlainObject(entry) ||
      typeof entry.drinkId !== 'string' ||
      typeof entry.timestamp !== 'number' ||
      typeof entry.dateKey !== 'string'
    ) {
      throw new Error('Backup contains malformed consumption log entries.');
    }
  }

  if (parsed.customDrinks !== undefined) {
    if (!Array.isArray(parsed.customDrinks)) {
      throw new Error('Backup customDrinks field must be an array.');
    }
    for (const drink of parsed.customDrinks) {
      if (!isPlainObject(drink) || typeof drink.id !== 'string' || typeof drink.name !== 'string') {
        throw new Error('Backup contains malformed custom drink entries.');
      }
    }
  }

  if (parsed.barcodeLinks !== undefined) {
    if (!Array.isArray(parsed.barcodeLinks)) {
      throw new Error('Backup barcodeLinks field must be an array.');
    }
    for (const link of parsed.barcodeLinks) {
      if (!isPlainObject(link) || typeof link.barcode !== 'string' || typeof link.drinkId !== 'string') {
        throw new Error('Backup contains malformed custom barcode entries.');
      }
    }
  }

  if (parsed.huntList !== undefined) {
    if (!Array.isArray(parsed.huntList) || !parsed.huntList.every((id) => typeof id === 'string')) {
      throw new Error('Backup huntList field must be an array of drink IDs.');
    }
  }

  if (parsed.settings !== undefined && !isPlainObject(parsed.settings)) {
    throw new Error('Backup settings field must be an object.');
  }

  return {
    logsCount: parsed.logs.length,
    customBarcodesCount: Array.isArray(parsed.barcodeLinks) ? parsed.barcodeLinks.length : 0,
    exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : undefined
  };
}

export async function importVaultBackup(rawJson: string): Promise<{ logsImported: number }> {
  validateVaultBackup(rawJson);
  const parsed = JSON.parse(rawJson) as {
    logs: ConsumptionLog[];
    customDrinks?: DrinkCatalogItem[];
    barcodeLinks?: CustomBarcodeLink[];
    settings?: Partial<UserSettings>;
    huntList?: string[];
  };

  await db.transaction('rw', db.logs, db.customDrinks, db.barcodeLinks, db.settings, async () => {
    await db.logs.clear();
    await db.customDrinks.clear();
    await db.barcodeLinks.clear();
    if (parsed.logs.length) {
      await db.logs.bulkAdd(parsed.logs.map(({ id: _id, ...rest }) => rest));
    }
    if (Array.isArray(parsed.customDrinks) && parsed.customDrinks.length) {
      await db.customDrinks.bulkPut(parsed.customDrinks);
    }
    if (Array.isArray(parsed.barcodeLinks) && parsed.barcodeLinks.length) {
      await db.barcodeLinks.bulkPut(parsed.barcodeLinks);
    }
    if (parsed.settings) {
      await db.settings.put({ ...DEFAULT_SETTINGS, ...parsed.settings, id: 'settings' });
    }
  });

  saveHuntList(Array.isArray(parsed.huntList) ? parsed.huntList : []);

  return { logsImported: parsed.logs.length };
}
