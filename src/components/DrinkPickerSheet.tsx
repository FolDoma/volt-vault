import React, { useMemo, useState } from 'react';
import { CalendarPlus, Plus, Search, X } from 'lucide-react';
import type { BrandId, DrinkCatalogItem } from '../types/drink';
import { BRANDS, getBrandMeta } from '../data/brands';
import { BottomSheet } from './BottomSheet';
import { hapticTick } from '../utils/haptics';

interface DrinkPickerSheetProps {
  open: boolean;
  dateLabel: string;
  dateKey: string | null;
  catalog: DrinkCatalogItem[];
  onClose: () => void;
  onSelectDrink: (drink: DrinkCatalogItem) => void;
}

/**
 * Fast Searchable Drink Picker for Backdating Scans in Calendar:
 * - Filters by Brand pill (All / Monster / HELL / Red Bull) + live search
 * - 16px search input on mobile to prevent browser zoom
 * - Minimum 44px touch targets with immediate tactile press feedback
 */
export const DrinkPickerSheet: React.FC<DrinkPickerSheetProps> = ({
  open,
  dateLabel,
  dateKey,
  catalog,
  onClose,
  onSelectDrink
}) => {
  const [brandFilter, setBrandFilter] = useState<'ALL' | BrandId>('ALL');
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return catalog.filter((d) => {
      if (brandFilter !== 'ALL' && d.brand !== brandFilter) return false;
      if (!q) return true;
      return (
        d.name.toLowerCase().includes(q) ||
        d.series.toLowerCase().includes(q) ||
        d.flavorTags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [catalog, brandFilter, query]);

  return (
    <BottomSheet
      open={open && Boolean(dateKey)}
      sheetKey="backdate-drink-picker-sheet"
      scrollResetKey={dateKey}
      maxHeightClass="max-h-[86dvh]"
      onClose={onClose}
      header={
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 font-display text-base font-bold">
                <CalendarPlus className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
                <span>Log Drink</span>
              </div>
              <p
                className="tabular-nums mt-0.5 truncate text-[11px] font-medium"
                style={{ color: 'var(--text-muted)' }}
              >
                For {dateLabel} · updates streaks & stats
              </p>
            </div>
            <button
              type="button"
              aria-label="Close drink picker"
              onClick={onClose}
              className="pressable flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
              style={{ background: 'var(--track)' }}
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Brand Filter Pills */}
          <div
            className="scroll-strip no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5"
            data-sheet-no-drag
          >
            <button
              type="button"
              onClick={() => {
                hapticTick();
                setBrandFilter('ALL');
              }}
              className="pressable min-h-[36px] shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold"
              style={
                brandFilter === 'ALL'
                  ? { background: 'var(--cta-bg)', color: 'var(--cta-fg)' }
                  : {
                      background: 'var(--glass)',
                      color: 'var(--text-muted)',
                      border: '1px solid var(--border)'
                    }
              }
            >
              All ({catalog.length})
            </button>
            {BRANDS.map((b) => {
              const active = brandFilter === b.id;
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => {
                    hapticTick();
                    setBrandFilter(b.id);
                  }}
                  className="pressable inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold"
                  style={
                    active
                      ? { background: 'var(--cta-bg)', color: 'var(--cta-fg)' }
                      : {
                          background: 'var(--glass)',
                          color: 'var(--text-muted)',
                          border: '1px solid var(--border)'
                        }
                  }
                >
                  <span className="h-2 w-2 rounded-full" style={{ background: b.accentColor }} />
                  <span>{b.shortName}</span>
                </button>
              );
            })}
          </div>

          {/* Fast Search Input (16px font on mobile to prevent zoom) */}
          <div className="glass-panel flex items-center gap-2 rounded-2xl px-3 py-2" data-sheet-no-drag>
            <Search className="h-4 w-4 shrink-0" style={{ color: 'var(--text-muted)' }} />
            <input
              type="search"
              enterKeyHint="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search flavor (e.g. Ultra White, Classic, Red Bull)…"
              className="w-full bg-transparent text-base outline-none sm:text-xs"
              style={{ color: 'var(--text)' }}
            />
            {query && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setQuery('')}
                className="flex h-7 w-7 items-center justify-center rounded-full"
                style={{ background: 'var(--track)' }}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      }
    >
      <div className="space-y-1.5 pt-2">
        {filtered.length ? (
          filtered.map((drink) => {
            const brand = getBrandMeta(drink.brand);
            return (
              <button
                key={drink.id}
                type="button"
                onClick={() => {
                  hapticTick();
                  setQuery('');
                  onSelectDrink(drink);
                }}
                className="pressable glass-panel flex min-h-[58px] w-full items-center gap-3 rounded-2xl px-3 py-2 text-left"
              >
                <img
                  src={drink.imageUrl}
                  alt={drink.name}
                  className="h-11 w-7 shrink-0 object-contain"
                  draggable={false}
                />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold">{drink.name}</div>
                  <div
                    className="tabular-nums flex items-center gap-1.5 text-[11px]"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <span className="h-1.5 w-1.5 rounded-full" style={{ background: brand.accentColor }} />
                    <span>{brand.shortName}</span>
                    <span className="opacity-35">·</span>
                    <span>{drink.caffeineMg} mg</span>
                    <span className="opacity-35">·</span>
                    <span>{drink.volumeMl} ml</span>
                  </div>
                </div>
                <span
                  className="inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 font-display text-[11px] font-bold"
                  style={{ background: 'var(--track)', color: 'var(--text)' }}
                >
                  <Plus className="h-3 w-3" /> Log
                </span>
              </button>
            );
          })
        ) : (
          <p className="py-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
            No drinks match &ldquo;{query}&rdquo;. Try another flavor or brand.
          </p>
        )}
      </div>
    </BottomSheet>
  );
};
