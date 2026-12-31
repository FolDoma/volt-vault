import React, { Suspense, lazy, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Bookmark, Eye, EyeOff, Flame, Grid2x2, Layers, Lock, Palette, Plus, RotateCcw, ScanBarcode, SearchX, Sparkles, Zap } from 'lucide-react';
import type {
  BrandId,
  ConsumptionLog,
  RarityTier,
  UnlockedDrinkState,
  UserSettings
} from '../types/drink';
import { BRANDS, CROSS_BRAND_FILTERS, getBrandMeta } from '../data/brands';
import { THEME_TOKENS } from '../utils/themeTokens';
import { getLocalDateKey } from '../db/vaultDb';
import { computeStreak, computeXpAndLevel } from '../utils/progression';
import { EASE_OUT } from '../utils/motion';
import { useBackHandler } from '../utils/backStack';
import { DieCutSticker } from '../components/DieCutSticker';
import type { CircularGalleryItem } from '../components/CircularGallery';
import { RubberSegment } from '../components/micro/RubberSegment';
import { JellyRadio } from '../components/micro/JellyRadio';
import { FuseButton } from '../components/micro/FuseButton';
import {
  VaultSearchSortBar,
  matchesVaultSearch,
  sortVaultStates,
  type VaultSortMode
} from '../components/VaultSearchSortBar';

const CircularGallery = lazy(() =>
  import('../components/CircularGallery').then((m) => ({ default: m.CircularGallery }))
);

export interface HomeScreenProps {
  unlockedStates: UnlockedDrinkState[];
  logs: ConsumptionLog[];
  settings: UserSettings;
  isLight: boolean;
  huntedIds: Set<string>;
  onToggleHunt: (drinkId: string) => void;
  onOpenDetail: (drinkId: string) => void;
  onQuickLog: (drinkId: string) => void;
  onQuickLogFavorite: (drinkId: string) => Promise<number | undefined>;
  onUndoQuickLog: (logId: number) => void;
  onOpenScanner: () => void;
  onOpenThemes: () => void;
  onActiveTintChange?: (tint: string) => void;
  onCanSnap?: () => void;
  onFilterSwitch?: () => void;
  renderGalleryWrapper?: (gallery: React.ReactNode, fallback: React.ReactNode) => React.ReactNode;
}

type ViewMode = 'flow' | 'grid';
type BrandFilter = 'ALL' | BrandId;

const compactNum = new Intl.NumberFormat(undefined, {
  notation: 'compact',
  maximumFractionDigits: 1
});

function formatCompactCount(n: number): string {
  return n >= 1000 ? compactNum.format(n) : String(n);
}

const RARITY_DOT: Record<RarityTier, string> = {
  Common: '#94A3B8',
  Uncommon: '#34D399',
  Rare: '#38BDF8',
  Epic: '#C084FC',
  Legendary: '#FBBF24'
};

export const HomeScreen: React.FC<HomeScreenProps> = ({
  unlockedStates,
  logs,
  settings,
  isLight,
  huntedIds,
  onToggleHunt,
  onOpenDetail,
  onQuickLog,
  onQuickLogFavorite,
  onUndoQuickLog,
  onOpenScanner,
  onOpenThemes,
  onActiveTintChange,
  onCanSnap,
  onFilterSwitch,
  renderGalleryWrapper
}) => {
  const [viewMode, setViewMode] = useState<ViewMode>('flow');
  const [brandFilter, setBrandFilter] = useState<BrandFilter>('ALL');
  const [subFilter, setSubFilter] = useState<string>('ALL');
  const [hideLocked, setHideLocked] = useState<boolean>(false);
  const [huntingOnly, setHuntingOnly] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchExpanded, setSearchExpanded] = useState<boolean>(false);
  const [sortMode, setSortMode] = useState<VaultSortMode>('default');
  const [xpPopId, setXpPopId] = useState(0);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const brandScopedList = useMemo(() => {
    if (brandFilter === 'ALL') return unlockedStates;
    return unlockedStates.filter((u) => u.drink.brand === brandFilter);
  }, [unlockedStates, brandFilter]);

  const huntedCountInScope = useMemo(
    () => brandScopedList.filter((u) => !u.unlocked && huntedIds.has(u.drink.id)).length,
    [brandScopedList, huntedIds]
  );

  const visibleList = useMemo(() => {
    const filtered = brandScopedList.filter((u) => {
      if (huntingOnly && (u.unlocked || !huntedIds.has(u.drink.id))) return false;
      if (!huntingOnly && hideLocked && !u.unlocked) return false;
      if (subFilter !== 'ALL') {
        if (brandFilter === 'ALL') {
          if (subFilter === 'SUGAR_FREE' && !u.drink.zeroSugar) return false;
          if (
            subFilter === 'HIGH_CAFFEINE' &&
            !(u.drink.caffeineMg >= 150 || u.drink.series === 'Strong')
          ) {
            return false;
          }
          if (
            subFilter === 'LIMITED' &&
            !(
              u.drink.series === 'Limited' ||
              u.drink.rarity === 'Legendary' ||
              u.drink.rarity === 'Epic'
            )
          ) {
            return false;
          }
        } else if (u.drink.series !== subFilter) {
          return false;
        }
      }
      if (normalizedQuery && !matchesVaultSearch(u, normalizedQuery)) return false;
      return true;
    });

    return sortVaultStates(filtered, sortMode);
  }, [
    brandScopedList,
    brandFilter,
    subFilter,
    hideLocked,
    huntingOnly,
    huntedIds,
    normalizedQuery,
    sortMode
  ]);

  const activeSubOptions = useMemo(() => {
    if (brandFilter === 'ALL') return CROSS_BRAND_FILTERS;
    return getBrandMeta(brandFilter).categories;
  }, [brandFilter]);

  const initialId = useMemo(() => {
    const unlocked = unlockedStates.filter((s) => s.unlocked);
    const latest = [...unlocked].sort((a, b) => (b.lastDrankAt ?? 0) - (a.lastDrankAt ?? 0))[0];
    return latest?.drink.id ?? unlockedStates[0]?.drink.id ?? '';
  }, [unlockedStates]);

  const [activeId, setActiveId] = useState<string>(initialId);
  const activeIdRef = useRef<string>(activeId);
  activeIdRef.current = activeId;

  const hasActiveFilters =
    normalizedQuery.length > 0 ||
    sortMode !== 'default' ||
    brandFilter !== 'ALL' ||
    subFilter !== 'ALL' ||
    hideLocked ||
    huntingOnly;

  const handleResetFilters = useCallback(() => {
    setSearchQuery('');
    setSearchExpanded(false);
    setSortMode('default');
    setBrandFilter('ALL');
    setSubFilter('ALL');
    setHideLocked(false);
    setHuntingOnly(false);
    onFilterSwitch?.();
  }, [onFilterSwitch]);

  // Back button while already on Vault resets Grid/filters/search/sort back to default Flow (All)
  const isVaultFiltered = viewMode !== 'flow' || hasActiveFilters || searchExpanded;

  useBackHandler(isVaultFiltered, () => {
    setViewMode('flow');
    setBrandFilter('ALL');
    setSubFilter('ALL');
    setHideLocked(false);
    setHuntingOnly(false);
    setSearchQuery('');
    setSearchExpanded(false);
    setSortMode('default');
  });

  const handleSelectBrand = (next: BrandFilter) => {
    navigator.vibrate?.(6);
    if (next !== brandFilter) onFilterSwitch?.();
    setBrandFilter(next);
    setSubFilter('ALL');
    const nextScope =
      next === 'ALL' ? unlockedStates : unlockedStates.filter((u) => u.drink.brand === next);
    const firstVisible = hideLocked ? nextScope.find((u) => u.unlocked) : nextScope[0];
    setActiveId(firstVisible?.drink.id ?? '');
  };

  const handleSelectSubFilter = (next: string) => {
    if (next !== subFilter) onFilterSwitch?.();
    setSubFilter(next);
  };

  const handleSelectSort = (next: VaultSortMode) => {
    if (next !== sortMode) onFilterSwitch?.();
    setSortMode(next);
    setActiveId('');
  };

  const handleGalleryActiveChange = useCallback(
    (nextId: string) => {
      if (nextId !== activeIdRef.current) {
        activeIdRef.current = nextId;
        setActiveId(nextId);
        onCanSnap?.();
      }
    },
    [onCanSnap]
  );

  const activeIndex = useMemo(() => {
    const idx = visibleList.findIndex((u) => u.drink.id === activeId);
    return idx >= 0 ? idx : 0;
  }, [visibleList, activeId]);

  const activeState = visibleList[activeIndex] ?? null;

  useEffect(() => {
    if (activeState?.drink.palette.accent) {
      onActiveTintChange?.(activeState.drink.palette.accent);
    }
  }, [activeState?.drink.palette.accent, onActiveTintChange]);

  const galleryItems: CircularGalleryItem[] = useMemo(
    () =>
      visibleList.map((u) => ({
        id: u.drink.id,
        imageUrl: u.drink.imageUrl,
        locked: !u.unlocked,
        accentColor: u.drink.palette.accent
      })),
    [visibleList]
  );

  const deferredGalleryItems = useDeferredValue(galleryItems);
  const flowGalleryItems =
    deferredGalleryItems.length > 0 ? deferredGalleryItems : galleryItems;

  const todayKey = getLocalDateKey();
  const todayLogs = logs.filter((l) => l.dateKey === todayKey);
  const todayCaffeine = todayLogs.reduce((s, l) => s + l.caffeineMg, 0);
  const todaySugar = todayLogs.reduce((s, l) => s + l.sugarG, 0);
  const limit = settings.dailyCaffeineLimitMg;
  const caffRatio = todayCaffeine / Math.max(limit, 1);
  const caffColor =
    caffRatio >= 1 ? 'var(--danger)' : caffRatio >= 0.75 ? 'var(--warn)' : 'var(--accent)';
  const microR = 7.5;
  const microCirc = 2 * Math.PI * microR;

  const { currentStreak } = computeStreak(logs);
  const { level } = computeXpAndLevel(logs);
  const scopedUnlockedCount = brandScopedList.filter((s) => s.unlocked).length;
  const scopedTotalCount = brandScopedList.length;
  const activeBrandMeta = brandFilter === 'ALL' ? null : getBrandMeta(brandFilter);

  const quickFavorites = useMemo(
    () =>
      [...unlockedStates]
        .filter((u) => u.count > 0)
        .sort((a, b) => b.count - a.count)
        .slice(0, 3),
    [unlockedStates]
  );

  const handleLog = (drinkId: string) => {
    navigator.vibrate?.(12);
    setXpPopId((n) => n + 1);
    onQuickLog(drinkId);
  };

  const activeTint =
    !isLight && activeState?.unlocked
      ? activeState.drink.palette.accent
      : 'var(--accent)';

  return (
    <div className="flex flex-col space-y-4">
      {/* Calm Header: Translucent Telemetry Pill + Flow/Grid Toggle + Theme Button */}
      <header className="flex items-center justify-between gap-2">
        <div
          className="flex min-w-0 items-center gap-2 rounded-full border px-2.5 py-1.5"
          style={{
            background: 'var(--surface-pill)',
            borderColor: 'var(--surface-pill-border)'
          }}
        >
          {/* Subtle Daily Caffeine Micro-Ring */}
          <svg
            viewBox="0 0 20 20"
            className="h-6 w-6 shrink-0 -rotate-90"
            aria-label={`Daily caffeine ${Math.round(caffRatio * 100)}% of limit`}
          >
            <circle cx="10" cy="10" r={microR} fill="none" stroke="var(--track)" strokeWidth="2.4" />
            <circle
              cx="10"
              cy="10"
              r={microR}
              fill="none"
              stroke={caffColor}
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeDasharray={microCirc}
              strokeDashoffset={microCirc * (1 - Math.min(caffRatio, 1))}
              style={{ transition: 'stroke-dashoffset 280ms var(--ease-out), stroke 200ms ease' }}
            />
          </svg>

          <div className="tabular-nums flex min-w-0 flex-1 flex-col leading-tight">
            <div
              className="flex items-center gap-1.5 whitespace-nowrap text-xs font-semibold"
              style={{ color: 'var(--text-muted)' }}
            >
              <span style={{ color: caffRatio >= 0.75 ? caffColor : 'var(--text)' }}>
                {todayCaffeine.toLocaleString()} mg
              </span>
              <span className="opacity-35">·</span>
              <span>{todaySugar.toLocaleString()} g</span>
            </div>
            <div
              className="mt-0.5 inline-flex items-center gap-1 whitespace-nowrap text-[11px] font-semibold"
              style={{ color: 'var(--warn)' }}
            >
              <Flame className="h-3 w-3 shrink-0" />
              <span>{currentStreak}d streak</span>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <RubberSegment<ViewMode>
            layoutId="editorialViewPill"
            ariaLabel="Collection view mode"
            value={viewMode}
            onChange={setViewMode}
            compact
            options={[
              { value: 'flow', label: 'Flow', icon: <Layers className="h-3 w-3" /> },
              { value: 'grid', label: 'Grid', icon: <Grid2x2 className="h-3 w-3" /> }
            ]}
          />

          <button
            type="button"
            aria-label="Themes and settings"
            onClick={() => {
              navigator.vibrate?.(6);
              onOpenThemes();
            }}
            className="pressable glass-panel flex h-11 w-11 items-center justify-center rounded-full"
            style={{ color: 'var(--text)' }}
          >
            <Palette className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Scalable Apple-Style Brand Filter JellyRadio Pill Bar */}
      <JellyRadio<BrandFilter>
        ariaLabel="Filter by brand"
        value={brandFilter}
        onChange={handleSelectBrand}
        options={[
          { value: 'ALL', label: 'All Brands' },
          ...BRANDS.map((b) => ({
            value: b.id,
            label: b.shortName,
            dotColor: b.accentColor
          }))
        ]}
      />

      {/* Dynamic Editorial Masthead + Compact Hide Undiscovered Pill */}
      <div className="space-y-2.5">
        <div className="flex items-end justify-between gap-2">
          <div className="min-w-0">
            <h1 className="display-heading whitespace-nowrap text-[clamp(26px,7.2vw,32px)] font-bold">
              {activeBrandMeta ? activeBrandMeta.shortName : 'All'}{' '}
              <span style={{ color: 'var(--accent)' }}>
                {activeBrandMeta ? 'Album' : 'Brands'}
              </span>
            </h1>
            <p className="tabular-nums mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
              {scopedUnlockedCount} of {scopedTotalCount} collected · Lv {level}
            </p>
          </div>

          {/* Compact Hunting + Hide Locked Toggle Pills */}
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              aria-pressed={huntingOnly}
              onClick={() => {
                navigator.vibrate?.(6);
                setHuntingOnly((v) => {
                  const next = !v;
                  if (next) setHideLocked(false);
                  return next;
                });
              }}
              className="pressable glass-panel inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-full px-2.5 py-1.5 text-[11px] font-semibold transition-colors"
              style={
                huntingOnly
                  ? { background: 'var(--warn)', color: '#09090b', borderColor: 'transparent' }
                  : { color: huntedCountInScope > 0 ? 'var(--warn)' : 'var(--text-muted)' }
              }
            >
              <Bookmark
                className="h-3.5 w-3.5"
                fill={huntingOnly || huntedCountInScope > 0 ? 'currentColor' : 'none'}
              />
              <span className="tabular-nums">
                {huntedCountInScope > 0 ? `Hunt ${huntedCountInScope}` : 'Hunt'}
              </span>
            </button>

            <button
              type="button"
              aria-pressed={hideLocked}
              onClick={() => {
                navigator.vibrate?.(6);
                setHideLocked((v) => {
                  const next = !v;
                  if (next) setHuntingOnly(false);
                  return next;
                });
              }}
              className="pressable glass-panel inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[11px] font-semibold transition-colors"
              style={
                hideLocked
                  ? { background: 'var(--cta-bg)', color: 'var(--cta-fg)', borderColor: 'transparent' }
                  : { color: 'var(--text-muted)' }
              }
            >
              {hideLocked ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              <span>{hideLocked ? 'Owned' : 'Hide locked'}</span>
            </button>
          </div>
        </div>

        {/* Dynamic Brand-Aware Sub-Category JellyRadio Strip */}
        <JellyRadio<string>
          ariaLabel="Filter by series"
          variant="subtle"
          value={subFilter}
          onChange={handleSelectSubFilter}
          options={activeSubOptions.map((f) => ({ value: f.value, label: f.label }))}
        />

        {/* Collapsible Apple-Style Search & Smart Sort Bar */}
        <VaultSearchSortBar
          query={searchQuery}
          onQueryChange={setSearchQuery}
          expanded={searchExpanded}
          onExpandedChange={setSearchExpanded}
          sortMode={sortMode}
          onSortChange={handleSelectSort}
          resultCount={visibleList.length}
          totalCount={scopedTotalCount}
        />
      </div>

      {/* Empty Search / Filter / Album / Hunt List State */}
      {visibleList.length === 0 ? (
        <div className="glass-panel flex flex-col items-center rounded-[26px] px-5 py-8 text-center">
          {huntingOnly && !normalizedQuery && brandFilter === 'ALL' && subFilter === 'ALL' && sortMode === 'default' ? (
            <Bookmark className="h-7 w-7 opacity-75" style={{ color: 'var(--warn)' }} />
          ) : hasActiveFilters ? (
            <SearchX className="h-7 w-7 opacity-75" style={{ color: 'var(--accent)' }} />
          ) : (
            <ScanBarcode className="h-7 w-7 opacity-70" style={{ color: 'var(--accent)' }} />
          )}
          <h2 className="display-heading mt-3 text-lg font-bold">
            {huntingOnly && !normalizedQuery && brandFilter === 'ALL' && subFilter === 'ALL' && sortMode === 'default'
              ? 'Your Hunt List is empty'
              : hasActiveFilters
                ? 'No cans match'
                : 'Your album is empty'}
          </h2>
          <p className="mt-1 max-w-[260px] text-xs" style={{ color: 'var(--text-muted)' }}>
            {huntingOnly && !normalizedQuery && brandFilter === 'ALL' && subFilter === 'ALL' && sortMode === 'default'
              ? 'Tap the bookmark icon on any locked can in Grid or Drink Details to track flavors you are hunting.'
              : normalizedQuery
                ? `No drinks match "${searchQuery.trim()}" with your current filters.`
                : hasActiveFilters
                  ? 'Try resetting your brand, series, or lock filters to browse the full vault.'
                  : 'Scan an energy drink barcode to unlock its die-cut sticker, or show locked slots.'}
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={handleResetFilters}
                className="pressable inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-5 py-2.5 font-display text-xs font-bold"
                style={{ background: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset Filters</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenScanner}
                className="pressable min-h-[44px] rounded-full px-5 py-2.5 font-display text-xs font-bold"
                style={{ background: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
              >
                Scan barcode
              </button>
            )}
          </div>
        </div>
      ) : viewMode === 'flow' ? (
        <>
          {/* VIEW 1: FRAMELESS DIE-CUT OGL CIRCULAR GALLERY */}
          <section className="relative -mx-4 flex flex-col items-center">
            <div className="relative w-full">
              {(() => {
                const galleryNode = (
                  <Suspense fallback={<div className="h-[252px] w-full" />}>
                    <CircularGallery
                      items={flowGalleryItems}
                      initialActiveId={activeState?.drink.id}
                      isLight={isLight}
                      themeAccent={THEME_TOKENS[settings.theme].accent}
                      bend={1.4}
                      scrollSpeed={1.6}
                      scrollEase={0.12}
                      onActiveChange={handleGalleryActiveChange}
                      onTapActive={onOpenDetail}
                    />
                  </Suspense>
                );

                const galleryFallback = activeState ? (
                  <div className="flex h-[252px] w-full flex-col items-center justify-center gap-2 px-4">
                    <button
                      type="button"
                      onClick={() => onOpenDetail(activeState.drink.id)}
                      className="pressable flex items-center justify-center"
                    >
                      <DieCutSticker
                        drink={activeState.drink}
                        mastery={activeState.mastery}
                        locked={!activeState.unlocked}
                        size="md"
                        interactive={false}
                      />
                    </button>
                  </div>
                ) : (
                  <div className="h-[252px] w-full" />
                );

                return renderGalleryWrapper
                  ? renderGalleryWrapper(galleryNode, galleryFallback)
                  : galleryNode;
              })()}

              {/* Compact Lock + Rarity Pill overlaid cleanly when centered can is locked */}
              {activeState && !activeState.unlocked && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <span
                    className="glass-panel-strong inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[10px] font-semibold"
                    style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
                  >
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ background: RARITY_DOT[activeState.drink.rarity] }}
                    />
                    <span>{activeState.drink.rarity}</span>
                    <Lock className="h-2.5 w-2.5 opacity-70" />
                  </span>
                </div>
              )}
            </div>

            {/* Crisp Floating HTML Typography synced to centered can */}
            {activeState && (
              <div className="-mt-1 mb-1 w-full max-w-[260px] px-4 text-center">
                <div
                  title={activeState.drink.name}
                  className="display-heading line-clamp-2 text-[15px] font-bold leading-tight [overflow-wrap:anywhere]"
                >
                  {activeState.unlocked ? activeState.drink.name : 'Undiscovered'}
                </div>
                <div
                  className="tabular-nums mt-0.5 truncate text-[11px] font-medium"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <span style={{ color: activeTint }}>
                    {activeState.drink.series}
                  </span>
                  {' · '}
                  {activeState.unlocked
                    ? `${activeState.count.toLocaleString()} logged`
                    : activeState.drink.rarity}
                </div>
              </div>
            )}
          </section>

          {/* Calm Frosted Footer Sheet for Active Can */}
          {activeState && (
            <section className="glass-panel-strong relative rounded-[26px] p-4">
              <AnimatePresence>
                {xpPopId > 0 && (
                  <motion.span
                    key={xpPopId}
                    initial={{ opacity: 0, y: 0, scale: 0.9 }}
                    animate={{ opacity: [0, 1, 0], y: -32, scale: 1.04 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.7, ease: EASE_OUT }}
                    className="pointer-events-none absolute -top-3 right-5 rounded-full px-2.5 py-0.5 font-mono text-[11px] font-bold"
                    style={{ background: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
                  >
                    +45 XP
                  </motion.span>
                )}
              </AnimatePresence>

              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold">
                    <span style={{ color: activeTint }}>{activeState.drink.rarity} edition</span>
                    {activeState.unlocked && (
                      <span style={{ color: 'var(--text-muted)' }}>· {activeState.mastery} foil</span>
                    )}
                  </div>
                  <h2
                    title={activeState.drink.name}
                    className="display-heading mt-0.5 line-clamp-2 text-lg font-bold leading-snug [overflow-wrap:anywhere]"
                  >
                    {activeState.drink.name}
                  </h2>
                  <p
                    className="mt-1 line-clamp-2 text-xs leading-relaxed"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {activeState.drink.flavorProfile}
                  </p>
                </div>

                {activeState.unlocked ? (
                  <button
                    type="button"
                    onClick={() => handleLog(activeState.drink.id)}
                    className="pressable shrink-0 rounded-full px-4 py-2.5 text-xs font-semibold"
                    style={{ background: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
                  >
                    <span className="inline-flex items-center gap-1">
                      <Plus className="h-3.5 w-3.5" /> Log
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onOpenScanner}
                    className="pressable shrink-0 rounded-full px-4 py-2.5 text-xs font-semibold"
                    style={{ background: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
                  >
                    <span className="inline-flex items-center gap-1">
                      <ScanBarcode className="h-3.5 w-3.5" /> Unlock
                    </span>
                  </button>
                )}
              </div>

              <div
                className="tabular-nums mt-3.5 flex items-center justify-between border-t pt-3 text-xs"
                style={{ borderColor: 'var(--border)' }}
              >
                <span style={{ color: 'var(--text-muted)' }}>{activeState.drink.caffeineMg} mg caffeine</span>
                <span style={{ color: 'var(--text-muted)' }}>{activeState.drink.sugarG} g sugar</span>
                <button
                  type="button"
                  onClick={() => onOpenDetail(activeState.drink.id)}
                  className="pressable inline-flex items-center gap-1 font-semibold"
                  style={{ color: activeTint }}
                >
                  <Sparkles className="h-3.5 w-3.5" /> Inspect
                </button>
              </div>
            </section>
          )}
        </>
      ) : (
        /* VIEW 2: FRAMELESS SILHOUETTE OVERVIEW GRID */
        <section className="grid grid-cols-3 gap-x-3 gap-y-6 pt-2">
          {visibleList.map((item) => {
            const isSel = activeState && item.drink.id === activeState.drink.id;
            const isHunted = !item.unlocked && huntedIds.has(item.drink.id);
            return (
              <div
                key={item.drink.id}
                className="relative flex flex-col items-center text-center"
              >
                {!item.unlocked && (
                  <button
                    type="button"
                    aria-label={isHunted ? `Remove ${item.drink.name} from Hunt List` : `Mark ${item.drink.name} as Hunting`}
                    aria-pressed={isHunted}
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleHunt(item.drink.id);
                    }}
                    className="pressable absolute right-0 top-0 z-30 flex h-9 w-9 items-center justify-center rounded-full"
                    style={{
                      color: isHunted ? 'var(--warn)' : 'var(--text-muted)',
                      background: isHunted ? 'var(--glass-strong)' : 'transparent'
                    }}
                  >
                    <Bookmark
                      className="h-3.5 w-3.5"
                      fill={isHunted ? 'currentColor' : 'none'}
                    />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    navigator.vibrate?.(6);
                    setActiveId(item.drink.id);
                    onOpenDetail(item.drink.id);
                  }}
                  className="pressable group flex w-full flex-col items-center text-center focus:outline-none"
                >
                <div className="relative flex h-[126px] w-full items-center justify-center">
                  {item.unlocked && (
                    <div
                      className="pointer-events-none absolute inset-2 rounded-full"
                      style={{
                        background: `radial-gradient(circle, color-mix(in srgb, ${item.drink.palette.accent} ${isSel ? '32%' : '14%'}, transparent) 0%, transparent 70%)`
                      }}
                    />
                  )}
                  <DieCutSticker
                    drink={item.drink}
                    mastery={item.mastery}
                    locked={!item.unlocked}
                    size="sm"
                    interactive={false}
                  />
                  <div
                    className="pointer-events-none absolute bottom-0 h-3 w-14 rounded-full blur-[5px]"
                    style={{ background: 'rgba(0,0,0,0.55)' }}
                  />
                  {!item.unlocked && (
                    <span
                      className="glass-panel-strong absolute bottom-2 z-20 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-semibold"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ background: RARITY_DOT[item.drink.rarity] }}
                      />
                      {item.drink.rarity}
                    </span>
                  )}
                </div>

                <div
                  title={item.drink.name}
                  className="mt-2 line-clamp-2 w-full text-[11px] font-semibold leading-tight [overflow-wrap:anywhere]"
                >
                  {item.unlocked || isHunted ? item.drink.name : 'Locked'}
                </div>
                <div
                  className="tabular-nums mt-0.5 w-full truncate text-[10px] font-medium"
                  style={{ color: item.unlocked ? item.drink.palette.accent : isHunted ? 'var(--warn)' : 'var(--text-muted)' }}
                >
                  {item.unlocked
                    ? `${formatCompactCount(item.count)}x · ${item.drink.series}`
                    : isHunted
                      ? `Hunting · ${item.drink.series}`
                      : item.drink.series}
                </div>
              </button>
              </div>
            );
          })}
        </section>
      )}

      {/* Compact 1-Tap Quick-Log Favorites Strip (Top 3 Most-Logged Drinks) */}
      {quickFavorites.length > 0 && (
        <section className="space-y-2 pt-1">
          <div className="flex items-center justify-between px-0.5">
            <span
              className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: 'var(--text-muted)' }}
            >
              <Zap className="h-3 w-3" style={{ color: 'var(--accent)' }} />
              Quick Log
            </span>
            <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              1-tap favorites
            </span>
          </div>
          <div className="scroll-strip no-scrollbar flex items-center gap-2 overflow-x-auto pb-0.5">
            {quickFavorites.map((fav) => (
              <FuseButton
                key={fav.drink.id}
                drinkName={fav.drink.name}
                caffeineMg={fav.drink.caffeineMg}
                imageUrl={fav.drink.imageUrl}
                accentColor={fav.drink.palette.accent}
                onLog={() => onQuickLogFavorite(fav.drink.id)}
                onUndo={onUndoQuickLog}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
