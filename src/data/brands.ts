import type { BrandDefinition, BrandId } from '../types/drink';

export const BRANDS: BrandDefinition[] = [
  {
    id: 'monster',
    name: 'Monster Energy',
    shortName: 'Monster',
    accentColor: '#95D600',
    categories: [
      { label: 'All', value: 'ALL' },
      { label: 'Core', value: 'Core' },
      { label: 'Ultra', value: 'Ultra' },
      { label: 'Juiced', value: 'Juiced' },
      { label: 'Rehab', value: 'Rehab' }
    ]
  },
  {
    id: 'hell',
    name: 'HELL Energy',
    shortName: 'HELL',
    accentColor: '#E30613',
    categories: [
      { label: 'All', value: 'ALL' },
      { label: 'Classic', value: 'Classic' },
      { label: 'Strong', value: 'Strong' },
      { label: 'Zero', value: 'Zero' },
      { label: 'New Gen', value: 'New Gen' },
      { label: '500 ml', value: '500 ml' }
    ]
  },
  {
    id: 'redbull',
    name: 'Red Bull',
    shortName: 'Red Bull',
    accentColor: '#3B82F6',
    categories: [
      { label: 'All', value: 'ALL' },
      { label: 'Classic', value: 'Classic' },
      { label: 'Sugarfree / Zero', value: 'Sugarfree' },
      { label: 'Editions', value: 'Editions' },
      { label: 'Seasonal', value: 'Seasonal' }
    ]
  }
];

export const CROSS_BRAND_FILTERS = [
  { label: 'All', value: 'ALL' },
  { label: 'Sugar-Free', value: 'SUGAR_FREE' },
  { label: 'High Caffeine', value: 'HIGH_CAFFEINE' },
  { label: 'Limited', value: 'LIMITED' }
] as const;

export const BRAND_MAP: Record<string, BrandDefinition> = Object.fromEntries(
  BRANDS.map((b) => [b.id, b])
);

export function getBrandMeta(id: BrandId): BrandDefinition {
  return (
    BRAND_MAP[id] ?? {
      id,
      name: id.charAt(0).toUpperCase() + id.slice(1),
      shortName: id.charAt(0).toUpperCase() + id.slice(1),
      accentColor: '#95D600',
      categories: [{ label: 'All', value: 'ALL' }]
    }
  );
}
