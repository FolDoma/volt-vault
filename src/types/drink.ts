export type BrandId = 'monster' | 'hell' | 'redbull' | 'burn' | 'custom';

export type DrinkSeries =
  | 'Core'
  | 'Ultra'
  | 'Juiced'
  | 'Rehab'
  | 'Reserve'
  | 'Special'
  | 'Classic'
  | 'Strong'
  | 'Zero'
  | 'New Gen'
  | '500 ml'
  | 'Limited'
  | 'Sugarfree'
  | 'Editions'
  | 'Seasonal'
  | 'Custom';

export type RarityTier = 'Common' | 'Uncommon' | 'Rare' | 'Epic' | 'Legendary';

export type MasteryTier = 'standard' | 'chrome' | 'gold' | 'holo';

export type ThemeId =
  | 'og-green'
  | 'hell-red'
  | 'redbull-racing'
  | 'ultra-frost'
  | 'mango-loco'
  | 'pipeline-pink'
  | 'ultra-violet'
  | 'stealth-cyan';

export interface BrandCategoryOption {
  label: string;
  value: string;
}

export interface BrandDefinition {
  id: BrandId;
  name: string;
  shortName: string;
  accentColor: string;
  categories: BrandCategoryOption[];
}

export type CanPattern =
  | 'claw'
  | 'ultra'
  | 'juiced'
  | 'nitro'
  | 'racing'
  | 'minimal';

export interface DrinkPalette {
  primary: string;
  secondary: string;
  accent: string;
  text: string;
}

export interface DrinkCatalogItem {
  id: string;
  brand: BrandId;
  name: string;
  series: DrinkSeries;
  rarity: RarityTier;
  caffeineMg: number;
  sugarG: number;
  calories: number;
  volumeMl: number;
  zeroSugar: boolean;
  specialty: string;
  flavorProfile: string;
  flavorTags: string[];
  barcodes: string[];
  imageUrl: string;
  palette: DrinkPalette;
  pattern: CanPattern;
}

export interface ConsumptionLog {
  id?: number;
  drinkId: string;
  scannedBarcode?: string;
  timestamp: number;
  dateKey: string; // YYYY-MM-DD local
  caffeineMg: number;
  sugarG: number;
  xpAwarded: number;
  wasFirstUnlock: boolean;
}

export interface CustomBarcodeLink {
  barcode: string;
  drinkId: string;
  createdAt: number;
}

export interface UserSettings {
  id: 'settings';
  theme: ThemeId;
  dailyCaffeineLimitMg: number;
  dailySugarLimitG?: number;
  dynamicAccentEnabled: boolean;
  animatedBackgrounds?: boolean;
  soundEnabled?: boolean;
  hapticsEnabled?: boolean;
  notificationsEnabled?: boolean;
  sleepSafeAlertEnabled?: boolean;
  streakReminderEnabled?: boolean;
  streakReminderTime?: string;
  onboardingCompleted?: boolean;
}

export interface UnlockedDrinkState {
  drink: DrinkCatalogItem;
  unlocked: boolean;
  count: number;
  firstUnlockedAt?: number;
  lastDrankAt?: number;
  mastery: MasteryTier;
  nextMasteryTarget: number | null;
}

export interface BadgeItem {
  id: string;
  title: string;
  description: string;
  icon: string;
  category: 'set' | 'milestone';
  tier: 'silver' | 'gold' | 'holo';
  unlocked: boolean;
  current: number;
  target: number;
  progressText: string;
}
