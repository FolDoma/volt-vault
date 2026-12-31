import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowUpDown, Check, Search, X } from 'lucide-react';
import type { RarityTier, UnlockedDrinkState } from '../types/drink';
import { getBrandMeta } from '../data/brands';
import { EASE_OUT } from '../utils/motion';
import { hapticTick } from '../utils/haptics';

export type VaultSortMode =
  | 'default'
  | 'most-logged'
  | 'highest-caffeine'
  | 'rarity'
  | 'recently-unlocked';

export interface VaultSortOption {
  value: VaultSortMode;
  label: string;
  shortLabel: string;
}

export const VAULT_SORT_OPTIONS: readonly VaultSortOption[] = [
  { value: 'default', label: 'Default', shortLabel: 'Sort' },
  { value: 'most-logged', label: 'Most Logged', shortLabel: 'Most Logged' },
  { value: 'highest-caffeine', label: 'Highest Caffeine', shortLabel: 'Caffeine' },
  { value: 'rarity', label: 'Rarity', shortLabel: 'Rarity' },
  { value: 'recently-unlocked', label: 'Recently Unlocked', shortLabel: 'Recent' }
] as const;

const RARITY_RANK: Record<RarityTier, number> = {
  Legendary: 5,
  Epic: 4,
  Rare: 3,
  Uncommon: 2,
  Common: 1
};

/**
 * Matches a drink against a lowercased, trimmed search query across:
 * name, brand (id / shortName / name), flavorProfile, flavorTags, and series.
 * Supports multi-word token queries (e.g. "monster ultra", "red bull zero").
 */
export function matchesVaultSearch(
  state: UnlockedDrinkState,
  normalizedQuery: string
): boolean {
  if (!normalizedQuery) return true;
  const tokens = normalizedQuery.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return true;

  const { drink } = state;
  const brandMeta = getBrandMeta(drink.brand);
  const haystack = [
    drink.name,
    drink.brand,
    brandMeta.shortName,
    brandMeta.name,
    drink.flavorProfile,
    drink.series,
    ...drink.flavorTags
  ]
    .join(' ')
    .toLowerCase();

  return tokens.every((token) => haystack.includes(token));
}

/**
 * Returns a sorted copy of the list for the selected VaultSortMode
 * (or the original array reference for 'default').
 */
export function sortVaultStates(
  list: UnlockedDrinkState[],
  sortMode: VaultSortMode
): UnlockedDrinkState[] {
  if (sortMode === 'default') return list;

  const copy = [...list];
  switch (sortMode) {
    case 'most-logged':
      copy.sort(
        (a, b) =>
          b.count - a.count ||
          (b.lastDrankAt ?? 0) - (a.lastDrankAt ?? 0) ||
          Number(b.unlocked) - Number(a.unlocked) ||
          a.drink.name.localeCompare(b.drink.name)
      );
      break;
    case 'highest-caffeine':
      copy.sort(
        (a, b) =>
          b.drink.caffeineMg - a.drink.caffeineMg ||
          b.count - a.count ||
          a.drink.name.localeCompare(b.drink.name)
      );
      break;
    case 'rarity':
      copy.sort(
        (a, b) =>
          RARITY_RANK[b.drink.rarity] - RARITY_RANK[a.drink.rarity] ||
          Number(b.unlocked) - Number(a.unlocked) ||
          b.count - a.count ||
          a.drink.name.localeCompare(b.drink.name)
      );
      break;
    case 'recently-unlocked':
      copy.sort((a, b) => {
        if (a.unlocked !== b.unlocked) return a.unlocked ? -1 : 1;
        const aTime = a.firstUnlockedAt ?? a.lastDrankAt ?? 0;
        const bTime = b.firstUnlockedAt ?? b.lastDrankAt ?? 0;
        return bTime - aTime || a.drink.name.localeCompare(b.drink.name);
      });
      break;
  }
  return copy;
}

export interface VaultSearchSortBarProps {
  query: string;
  onQueryChange: (next: string) => void;
  expanded: boolean;
  onExpandedChange: (next: boolean) => void;
  sortMode: VaultSortMode;
  onSortChange: (next: VaultSortMode) => void;
  resultCount: number;
  totalCount: number;
}

export const VaultSearchSortBar: React.FC<VaultSearchSortBarProps> = ({
  query,
  onQueryChange,
  expanded,
  onExpandedChange,
  sortMode,
  onSortChange,
  resultCount,
  totalCount
}) => {
  const reduceMotion = useReducedMotion();
  const [sortOpen, setSortOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const sortMenuRef = useRef<HTMLDivElement>(null);

  const isSearchOpen = expanded || query.length > 0;
  const activeSortOption =
    VAULT_SORT_OPTIONS.find((o) => o.value === sortMode) ?? VAULT_SORT_OPTIONS[0];
  const isSortActive = sortMode !== 'default';
  const showCountHint = query.trim().length > 0 || resultCount !== totalCount;

  // Focus input smoothly when expanding search
  useEffect(() => {
    if (expanded) {
      const id = window.requestAnimationFrame(() => {
        inputRef.current?.focus();
      });
      return () => window.cancelAnimationFrame(id);
    }
  }, [expanded]);

  // Dismiss sort popover on outside pointerdown or Escape
  useEffect(() => {
    if (!sortOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (sortMenuRef.current && !sortMenuRef.current.contains(e.target as Node)) {
        setSortOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSortOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [sortOpen]);

  const handleOpenSearch = () => {
    hapticTick();
    setSortOpen(false);
    onExpandedChange(true);
  };

  const handleClearOrCloseSearch = () => {
    hapticTick();
    if (query.length > 0) {
      onQueryChange('');
      inputRef.current?.focus();
    } else {
      onExpandedChange(false);
    }
  };

  const handleSelectSort = (next: VaultSortMode) => {
    hapticTick();
    setSortOpen(false);
    if (next !== sortMode) {
      onSortChange(next);
    }
  };

  return (
    <div className="relative flex min-h-[44px] w-full items-center justify-between gap-2">
      {/* Left: Collapsible Apple-style Search Control */}
      <div className="relative flex min-w-0 flex-1 items-center">
        <AnimatePresence mode="wait" initial={false}>
          {isSearchOpen ? (
            <motion.div
              key="search-expanded"
              initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scaleX: 0.92, x: -6 }}
              animate={{ opacity: 1, scaleX: 1, x: 0 }}
              exit={reduceMotion ? { opacity: 0 } : { opacity: 0, scaleX: 0.94, x: -4 }}
              transition={{ duration: 0.18, ease: EASE_OUT }}
              style={{
                transformOrigin: 'left center',
                background: 'var(--surface-pill)',
                borderColor: 'var(--border-highlight)'
              }}
              className="flex h-11 w-full items-center rounded-full border pl-3.5 pr-0.5"
            >
              <Search
                className="mr-2 h-4 w-4 shrink-0"
                style={{ color: 'var(--text-muted)' }}
                aria-hidden="true"
              />
              <input
                ref={inputRef}
                type="search"
                value={query}
                onChange={(e) => onQueryChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    onQueryChange('');
                    onExpandedChange(false);
                    inputRef.current?.blur();
                  } else if (e.key === 'Enter') {
                    inputRef.current?.blur();
                  }
                }}
                enterKeyHint="search"
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                placeholder="Search flavor, brand, series…"
                aria-label="Search vault drinks"
                className="min-w-0 flex-1 bg-transparent text-base leading-normal outline-none placeholder:opacity-55 sm:text-xs"
                style={{ color: 'var(--text)' }}
              />
              <button
                type="button"
                onClick={handleClearOrCloseSearch}
                aria-label={query.length > 0 ? 'Clear search' : 'Close search'}
                className="pressable flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
                style={{ color: 'var(--text-muted)' }}
              >
                <span
                  className="flex h-6 w-6 items-center justify-center rounded-full"
                  style={{ background: 'var(--track)' }}
                >
                  <X className="h-3.5 w-3.5" />
                </span>
              </button>
            </motion.div>
          ) : (
            <motion.div
              key="search-collapsed"
              initial={reduceMotion ? { opacity: 0 } : { opacity: 0, x: -4 }}
              animate={{ opacity: 1, x: 0 }}
              exit={reduceMotion ? { opacity: 0 } : { opacity: 0, x: -4 }}
              transition={{ duration: 0.14, ease: EASE_OUT }}
              className="flex min-w-0 items-center gap-2"
            >
              <button
                type="button"
                onClick={handleOpenSearch}
                aria-label="Search vault"
                className="pressable inline-flex h-11 items-center gap-2 rounded-full border px-3.5 text-xs font-semibold"
                style={{
                  background: 'var(--surface-pill)',
                  borderColor: 'var(--surface-pill-border)',
                  color: 'var(--text-muted)'
                }}
              >
                <Search className="h-3.5 w-3.5 shrink-0" />
                <span>Search</span>
              </button>

              {showCountHint && (
                <span
                  className="tabular-nums truncate text-[11px] font-medium"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {resultCount} {resultCount === 1 ? 'can' : 'cans'}
                </span>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Right: Compact Sort Pill + Popover Menu */}
      <div ref={sortMenuRef} className="relative shrink-0">
        <button
          type="button"
          onClick={() => {
            hapticTick();
            setSortOpen((v) => !v);
          }}
          aria-haspopup="menu"
          aria-expanded={sortOpen}
          aria-label={`Sort cans: ${activeSortOption.label}`}
          className={`pressable relative inline-flex h-11 items-center justify-center gap-1.5 rounded-full border text-xs font-semibold transition-colors ${
            isSearchOpen ? 'w-11 px-0' : 'px-3.5'
          }`}
          style={
            isSortActive
              ? {
                  background: 'var(--glass-strong)',
                  borderColor: 'var(--border-highlight)',
                  color: 'var(--text)'
                }
              : {
                  background: 'var(--surface-pill)',
                  borderColor: 'var(--surface-pill-border)',
                  color: 'var(--text-muted)'
                }
          }
        >
          <ArrowUpDown
            className="h-3.5 w-3.5 shrink-0"
            style={{ color: isSortActive ? 'var(--accent)' : undefined }}
          />
          {!isSearchOpen && <span>{activeSortOption.shortLabel}</span>}
          {isSearchOpen && isSortActive && (
            <span
              className="pointer-events-none absolute right-2 top-2 h-1.5 w-1.5 rounded-full"
              style={{ background: 'var(--accent)' }}
              aria-hidden="true"
            />
          )}
        </button>

        <AnimatePresence>
          {sortOpen && (
            <motion.div
              role="menu"
              aria-label="Sort vault drinks"
              initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.94, y: -4 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: -3 }}
              transition={{ duration: 0.16, ease: EASE_OUT }}
              style={{ transformOrigin: 'top right' }}
              className="glass-panel-strong neon-shadow absolute right-0 top-full z-40 mt-1.5 w-52 rounded-2xl p-1.5"
            >
              {VAULT_SORT_OPTIONS.map((opt) => {
                const selected = opt.value === sortMode;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="menuitemradio"
                    aria-checked={selected}
                    onClick={() => handleSelectSort(opt.value)}
                    className="pressable flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold transition-colors"
                    style={
                      selected
                        ? {
                            background: 'var(--track)',
                            color: 'var(--text)'
                          }
                        : {
                            color: 'var(--text-muted)'
                          }
                    }
                  >
                    <span>{opt.label}</span>
                    {selected && (
                      <Check
                        className="h-3.5 w-3.5 shrink-0"
                        style={{ color: 'var(--accent)' }}
                      />
                    )}
                  </button>
                );
              })}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};
