import React, { Suspense, lazy, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  Award,
  Compass,
  Flame,
  Moon,
  Share2,
  Shield,
  Snowflake,
  Sparkles,
  Trophy,
  Zap
} from 'lucide-react';
import type {
  BadgeItem,
  ConsumptionLog,
  UnlockedDrinkState,
  UserSettings
} from '../types/drink';
import { getLocalDateKey } from '../db/vaultDb';
import { BRANDS, getBrandMeta } from '../data/brands';
import { computeBadges, computeStreak } from '../utils/progression';
import { EASE_OUT } from '../utils/motion';
import { ActiveCaffeineCard } from '../components/ActiveCaffeineCard';

const RecapModal = lazy(() =>
  import('../components/RecapModal').then((m) => ({ default: m.RecapModal }))
);

interface StatsScreenProps {
  logs: ConsumptionLog[];
  unlockedStates: UnlockedDrinkState[];
  settings: UserSettings;
  isLight: boolean;
  onOpenDetail: (drinkId: string) => void;
}

type RangeKey = 'week' | 'month' | 'all';

function getLimitColor(ratio: number): string {
  if (ratio >= 1) return 'var(--danger)';
  if (ratio >= 0.75) return 'var(--warn)';
  return 'var(--accent)';
}

function renderBadgeIcon(icon: string, className: string) {
  switch (icon) {
    case 'snowflake':
      return <Snowflake className={className} />;
    case 'flame':
      return <Flame className={className} />;
    case 'award':
      return <Award className={className} />;
    case 'zap':
      return <Zap className={className} />;
    case 'shield':
      return <Shield className={className} />;
    case 'moon':
      return <Moon className={className} />;
    case 'compass':
      return <Compass className={className} />;
    case 'trophy':
      return <Trophy className={className} />;
    default:
      return <Sparkles className={className} />;
  }
}

function getBadgeMedallionStyle(badge: BadgeItem): React.CSSProperties {
  if (!badge.unlocked) {
    return {
      background: 'var(--track)',
      color: 'var(--text-muted)',
      borderColor: 'var(--border)'
    };
  }
  if (badge.tier === 'holo') {
    return {
      background:
        'linear-gradient(135deg, rgba(56,189,248,0.28) 0%, rgba(192,132,252,0.32) 50%, rgba(250,204,21,0.28) 100%)',
      color: '#F8FAFC',
      borderColor: 'rgba(192,132,252,0.55)'
    };
  }
  if (badge.tier === 'gold') {
    return {
      background: 'linear-gradient(135deg, rgba(250,204,21,0.28) 0%, rgba(245,158,11,0.16) 100%)',
      color: '#FACC15',
      borderColor: 'rgba(250,204,21,0.45)'
    };
  }
  return {
    background: 'linear-gradient(135deg, rgba(226,232,240,0.24) 0%, rgba(148,163,184,0.14) 100%)',
    color: 'var(--text)',
    borderColor: 'var(--border-highlight)'
  };
}
const compactFormatter = new Intl.NumberFormat(undefined, {
  notation: 'compact',
  maximumFractionDigits: 1
});

function formatMetric(val: number): string {
  return val >= 10_000 ? compactFormatter.format(val) : val.toLocaleString();
}

export const StatsScreen: React.FC<StatsScreenProps> = ({
  logs,
  unlockedStates,
  settings,
  onOpenDetail
}) => {
  const [range, setRange] = useState<RangeKey>('week');
  const [recapOpen, setRecapOpen] = useState(false);

  const catalog = useMemo(() => unlockedStates.map((u) => u.drink), [unlockedStates]);

  const todayKey = getLocalDateKey();
  const todayLogs = useMemo(() => logs.filter((l) => l.dateKey === todayKey), [logs, todayKey]);
  const todayCaff = todayLogs.reduce((s, l) => s + l.caffeineMg, 0);
  const todaySugar = todayLogs.reduce((s, l) => s + l.sugarG, 0);

  const filteredLogs = useMemo(() => {
    if (range === 'all') return logs;
    const days = range === 'week' ? 7 : 30;
    const cutoff = Date.now() - days * 86400000;
    return logs.filter((l) => l.timestamp >= cutoff);
  }, [logs, range]);

  const totalCaffeine = filteredLogs.reduce((s, l) => s + l.caffeineMg, 0);
  const totalSugar = filteredLogs.reduce((s, l) => s + l.sugarG, 0);
  const periodDays = range === 'week' ? 7 : range === 'month' ? 30 : Math.max(1, new Set(logs.map((l) => l.dateKey)).size);
  const avgDailyCaff = Math.round(totalCaffeine / periodDays);

  const { currentStreak, longestStreak } = computeStreak(logs);
  const badges = computeBadges(unlockedStates, logs);
  const unlockedCount = unlockedStates.filter((u) => u.unlocked).length;

  // Dual Concentric Apple Fitness-style Daily Rings (Outer: Caffeine, Inner: Sugar)
  const sugarLimitG = settings.dailySugarLimitG ?? 50;
  const caffRatio = todayCaff / Math.max(settings.dailyCaffeineLimitMg, 1);
  const sugarRatio = todaySugar / Math.max(sugarLimitG, 1);
  const caffPct = Math.min(caffRatio, 1);
  const sugarPct = Math.min(sugarRatio, 1);
  const caffColor = getLimitColor(caffRatio);
  const sugarColor = getLimitColor(sugarRatio);
  const outerR = 44;
  const innerR = 32;
  const outerCirc = 2 * Math.PI * outerR;
  const innerCirc = 2 * Math.PI * innerR;
  const caffOver = caffRatio >= 1;
  const sugarOver = sugarRatio >= 1;

  // Last 7 days segmented bars
  const last7Days = useMemo(() => {
    const byDate = new Map<string, { caff: number; sugar: number; cans: number }>();
    for (const l of logs) {
      const prev = byDate.get(l.dateKey) ?? { caff: 0, sugar: 0, cans: 0 };
      prev.caff += l.caffeineMg;
      prev.sugar += l.sugarG;
      prev.cans += 1;
      byDate.set(l.dateKey, prev);
    }
    const arr: { key: string; label: string; caff: number; sugar: number; cans: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = getLocalDateKey(d);
      const entry = byDate.get(key);
      arr.push({
        key,
        label: d.toLocaleString('en-US', { weekday: 'narrow' }),
        caff: entry?.caff ?? 0,
        sugar: entry?.sugar ?? 0,
        cans: entry?.cans ?? 0
      });
    }
    return arr;
  }, [logs]);

  const maxBarCaff = Math.max(settings.dailyCaffeineLimitMg * 1.15, ...last7Days.map((d) => d.caff), 400);

  const favorites = useMemo(
    () =>
      [...unlockedStates]
        .filter((u) => u.count > 0)
        .sort((a, b) => b.count - a.count)
        .slice(0, 3),
    [unlockedStates]
  );

  return (
    <div className="space-y-4">
      {/* Header + Recap Pill + Sliding Range Toggle (360–412px Safe) */}
      <header className="flex items-center justify-between gap-1.5">
        <div className="flex min-w-0 items-center gap-1.5">
          <h1 className="display-heading shrink-0 text-[26px] font-bold">Stats</h1>
          <button
            type="button"
            onClick={() => {
              navigator.vibrate?.(6);
              setRecapOpen(true);
            }}
            className="pressable glass-panel inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold"
            style={{ color: 'var(--accent)' }}
          >
            <Share2 className="h-3 w-3 shrink-0" />
            <span>Recap</span>
          </button>
        </div>
        <div className="glass-panel flex shrink-0 rounded-full p-0.5 text-[11px] font-semibold">
          {(['week', 'month', 'all'] as RangeKey[]).map((r) => {
            const active = range === r;
            return (
              <button
                key={r}
                type="button"
                onClick={() => {
                  navigator.vibrate?.(6);
                  setRange(r);
                }}
                className="pressable relative min-h-[34px] rounded-full px-2.5 py-1 capitalize"
                style={{ color: active ? 'var(--cta-fg)' : 'var(--text-muted)' }}
              >
                {active && (
                  <motion.span
                    layoutId="statsRangePill"
                    transition={{ duration: 0.2, ease: EASE_OUT }}
                    className="absolute inset-0 rounded-full"
                    style={{ background: 'var(--cta-bg)' }}
                  />
                )}
                <span className="relative z-10">{r}</span>
              </button>
            );
          })}
        </div>
      </header>

      {/* Apple Health / Fitness Daily Rings Card */}
      <section className="glass-panel rounded-[26px] p-5">
        <div className="flex items-center gap-5">
          {/* Concentric Dual Progress Rings */}
          <div className="relative h-[108px] w-[108px] shrink-0">
            <svg viewBox="0 0 108 108" className="h-full w-full -rotate-90">
              {/* Outer track + ring: Caffeine */}
              <circle cx="54" cy="54" r={outerR} fill="none" stroke="var(--track)" strokeWidth="8.5" />
              <motion.circle
                cx="54"
                cy="54"
                r={outerR}
                fill="none"
                stroke={caffColor}
                strokeWidth="8.5"
                strokeLinecap="round"
                strokeDasharray={outerCirc}
                initial={false}
                animate={{ strokeDashoffset: outerCirc * (1 - caffPct) }}
                transition={{ duration: 0.45, ease: EASE_OUT }}
              />
              {/* Inner track + ring: Sugar */}
              <circle cx="54" cy="54" r={innerR} fill="none" stroke="var(--track)" strokeWidth="8.5" />
              <motion.circle
                cx="54"
                cy="54"
                r={innerR}
                fill="none"
                stroke={sugarColor}
                strokeWidth="8.5"
                strokeLinecap="round"
                strokeDasharray={innerCirc}
                initial={false}
                animate={{ strokeDashoffset: innerCirc * (1 - sugarPct) }}
                transition={{ duration: 0.45, ease: EASE_OUT }}
              />
            </svg>
            <div className="tabular-nums absolute inset-0 flex flex-col items-center justify-center">
              <span className="display-heading text-base font-bold leading-none">
                {todayLogs.length}
              </span>
              <span className="mt-0.5 text-[9px]" style={{ color: 'var(--text-muted)' }}>
                today
              </span>
            </div>
          </div>

          {/* Aligned Baseline Primary Metrics */}
          <div className="min-w-0 flex-1 space-y-3">
            <div>
              <div className="flex items-center gap-1.5 text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
                <span className="h-2 w-2 rounded-full" style={{ background: caffColor }} />
                Caffeine today
              </div>
              <div className="tabular-nums mt-0.5 flex items-baseline gap-1.5">
                <strong
                  className="display-heading text-2xl font-bold leading-none"
                  style={{ color: caffRatio >= 0.75 ? caffColor : undefined }}
                >
                  {todayCaff.toLocaleString()}
                </strong>
                <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  / {settings.dailyCaffeineLimitMg} mg
                </span>
              </div>
            </div>

            <div>
              <div className="flex items-center gap-1.5 text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
                <span className="h-2 w-2 rounded-full" style={{ background: sugarColor }} />
                Sugar today
              </div>
              <div className="tabular-nums mt-0.5 flex items-baseline gap-1.5">
                <strong
                  className="display-heading text-2xl font-bold leading-none"
                  style={{ color: sugarRatio >= 0.75 ? sugarColor : undefined }}
                >
                  {todaySugar.toLocaleString()}
                </strong>
                <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  / {sugarLimitG} g
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Restrained Gentle Warning Pill when Personal Limit Reached */}
        {(caffOver || sugarOver) && (
          <div
            className="mt-4 flex items-center gap-2 rounded-2xl border px-3 py-2 text-[11px] font-medium"
            style={{
              background: 'rgba(255, 69, 58, 0.08)',
              borderColor: 'rgba(255, 69, 58, 0.24)',
              color: 'var(--danger)'
            }}
          >
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
            <span>
              {caffOver && sugarOver
                ? 'Daily caffeine & sugar targets reached — consider hydrating.'
                : caffOver
                  ? 'Daily caffeine target reached — consider switching to water or Caffeine-Free.'
                  : 'Daily sugar target reached — Zero / Ultra cans keep it at 0 g.'}
            </span>
          </div>
        )}
      </section>

      {/* Live Active Caffeine Half-Life Curve (-4h to +12h) */}
      <ActiveCaffeineCard logs={logs} dailyLimitMg={settings.dailyCaffeineLimitMg} />

      {/* Bento Row: Streaks + Period Summary (320px Overflow-Safe & Pluralized) */}
      <section className="grid grid-cols-2 gap-3">
        <div className="glass-panel min-w-0 flex flex-col justify-between rounded-[24px] p-4">
          <div className="flex items-center justify-between text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
            <span>Streak</span>
            <Flame className="h-4 w-4 shrink-0 text-amber-400" />
          </div>
          <div className="tabular-nums mt-3 flex flex-wrap items-baseline gap-1">
            <strong className="display-heading text-[28px] font-bold leading-none">
              {currentStreak.toLocaleString()}
            </strong>
            <span className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
              {currentStreak === 1 ? 'day' : 'days'}
            </span>
          </div>
          <div className="tabular-nums mt-1.5 truncate text-[11px]" style={{ color: 'var(--text-muted)' }}>
            Best {longestStreak}d · {unlockedCount}/{unlockedStates.length}
          </div>
        </div>

        <div className="glass-panel min-w-0 flex flex-col justify-between rounded-[24px] p-4">
          <div className="text-xs font-medium capitalize" style={{ color: 'var(--text-muted)' }}>
            {range === 'all' ? 'All-time' : `This ${range}`}
          </div>
          <div
            title={`${totalCaffeine.toLocaleString()} mg`}
            className="tabular-nums mt-3 flex flex-wrap items-baseline gap-1"
          >
            <strong className="display-heading text-[24px] font-bold leading-none">
              {formatMetric(totalCaffeine)}
            </strong>
            <span className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>mg</span>
          </div>
          <div className="tabular-nums mt-1.5 truncate text-[11px]" style={{ color: 'var(--text-muted)' }}>
            {formatMetric(avgDailyCaff)} mg/d · {formatMetric(totalSugar)}g
          </div>
        </div>
      </section>

      {/* Minimal 7-Day Segmented Bars */}
      <section className="glass-panel rounded-[26px] p-5">
        <div className="mb-4 flex items-baseline justify-between">
          <h2 className="display-heading text-[15px] font-bold">7-day intake</h2>
          <span className="tabular-nums text-[11px]" style={{ color: 'var(--text-muted)' }}>
            Limit {settings.dailyCaffeineLimitMg} mg
          </span>
        </div>

        <div className="relative flex h-32 items-end justify-between gap-2.5 pt-3">
          {/* Hairline daily limit threshold */}
          <div
            className="pointer-events-none absolute left-0 right-0 border-t border-dashed"
            style={{
              bottom: `${(settings.dailyCaffeineLimitMg / maxBarCaff) * 100}%`,
              borderColor: 'var(--danger)',
              opacity: 0.45
            }}
          />

          {last7Days.map((day) => {
            const hPct = Math.max((day.caff / maxBarCaff) * 100, day.caff > 0 ? 10 : 4);
            const over = day.caff > settings.dailyCaffeineLimitMg;
            return (
              <div key={day.key} className="flex h-full flex-1 flex-col items-center justify-end gap-2">
                <div className="relative flex h-full w-full max-w-[24px] items-end overflow-hidden rounded-full" style={{ background: 'var(--track)' }}>
                  <motion.div
                    initial={false}
                    animate={{ scaleY: hPct / 100 }}
                    transition={{ duration: 0.24, ease: EASE_OUT }}
                    className="h-full w-full origin-bottom rounded-full"
                    style={{
                      background: over
                        ? 'var(--danger)'
                        : day.caff > 0
                          ? 'var(--accent)'
                          : 'transparent'
                    }}
                  />
                </div>
                <span className="tabular-nums font-mono text-[10px] font-medium" style={{ color: 'var(--text-muted)' }}>
                  {day.label}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Brand Breakdown Bento (Favorite Brand + Per-Brand Collection & Scans) */}
      <section className="glass-panel rounded-[26px] p-5">
        {(() => {
          const brandRows = BRANDS.map((b) => {
            const items = unlockedStates.filter((u) => u.drink.brand === b.id);
            const unlocked = items.filter((u) => u.unlocked).length;
            const scans = items.reduce((sum, u) => sum + u.count, 0);
            return { brand: b, unlocked, total: items.length, scans };
          });
          const topBrand = [...brandRows].sort((a, b) => b.scans - a.scans)[0];
          return (
            <>
              <div className="mb-3 flex items-baseline justify-between">
                <h2 className="display-heading text-[15px] font-bold">Brands</h2>
                <span className="tabular-nums text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {topBrand && topBrand.scans > 0
                    ? `Top: ${topBrand.brand.shortName}`
                    : `${BRANDS.length} brands`}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {brandRows.map(({ brand, unlocked, total, scans }) => (
                  <div
                    key={brand.id}
                    className="rounded-2xl border p-3"
                    style={{
                      background: 'var(--glass-strong)',
                      borderColor: 'var(--border)'
                    }}
                  >
                    <div className="flex items-center gap-1.5">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ background: brand.accentColor }}
                      />
                      <span className="truncate text-xs font-bold">{brand.shortName}</span>
                    </div>
                    <div className="tabular-nums mt-2 flex items-baseline gap-1">
                      <strong className="display-heading text-lg font-bold leading-none">
                        {scans.toLocaleString()}
                      </strong>
                      <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        {scans === 1 ? 'can' : 'cans'}
                      </span>
                    </div>
                    <div
                      className="tabular-nums mt-1 text-[11px]"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {unlocked} / {total} unlocked
                    </div>
                  </div>
                ))}
              </div>
            </>
          );
        })()}
      </section>

      {/* Favorite Drinks Compact Bento */}
      <section className="glass-panel rounded-[26px] p-5">
        <div className="mb-3 flex items-baseline justify-between">
          <h2 className="display-heading text-[15px] font-bold">Top favorites</h2>
          <span className="tabular-nums text-[11px]" style={{ color: 'var(--text-muted)' }}>
            {logs.length.toLocaleString()} {logs.length === 1 ? 'scan' : 'scans'}
          </span>
        </div>

        {favorites.length ? (
          <div className="divide-y divide-white/10">
            {favorites.map((fav, idx) => (
              <button
                key={fav.drink.id}
                type="button"
                onClick={() => onOpenDetail(fav.drink.id)}
                className="pressable flex min-h-[52px] w-full items-center gap-3 py-2.5 text-left first:pt-0 last:pb-0"
              >
                <span className="tabular-nums w-4 font-mono text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                  {idx + 1}
                </span>
                <img
                  src={fav.drink.imageUrl}
                  alt={fav.drink.name}
                  className="h-10 w-7 shrink-0 object-contain"
                  draggable={false}
                />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold">{fav.drink.name}</div>
                  <div className="tabular-nums text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    {getBrandMeta(fav.drink.brand).shortName} · {fav.drink.series} · {fav.mastery}
                  </div>
                </div>
                <strong className="tabular-nums shrink-0 font-mono text-sm font-semibold">
                  {fav.count.toLocaleString()}x
                </strong>
              </button>
            ))}
          </div>
        ) : (
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            Scan your first cans to build your favorites list.
          </p>
        )}
      </section>

      {/* Collectible Achievements & Set Completion Bento */}
      <section className="glass-panel rounded-[26px] p-5">
        <div className="mb-3 flex items-baseline justify-between">
          <h2 className="display-heading text-[15px] font-bold">Achievements</h2>
          <span className="tabular-nums text-[11px]" style={{ color: 'var(--text-muted)' }}>
            {badges.filter((b) => b.unlocked).length} / {badges.length} earned
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          {badges.map((b) => {
            const pct = Math.min(1, b.current / Math.max(b.target, 1));
            return (
              <div
                key={b.id}
                className="flex flex-col justify-between rounded-2xl border p-3"
                style={{
                  borderColor: b.unlocked ? 'var(--border-highlight)' : 'var(--border)',
                  background: b.unlocked ? 'var(--glass-strong)' : 'transparent',
                  opacity: b.unlocked ? 1 : 0.65
                }}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border"
                      style={getBadgeMedallionStyle(b)}
                    >
                      {renderBadgeIcon(b.icon, 'h-4 w-4')}
                    </span>
                    <span
                      className="tabular-nums font-mono text-[10px] font-bold"
                      style={{ color: b.unlocked ? 'var(--accent)' : 'var(--text-muted)' }}
                    >
                      {b.progressText}
                    </span>
                  </div>
                  <div className="mt-2.5 text-xs font-semibold leading-snug">{b.title}</div>
                  <div
                    className="mt-0.5 line-clamp-2 text-[10px] leading-snug"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {b.description}
                  </div>
                </div>

                {/* Crisp Progress Bar */}
                <div
                  className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full"
                  style={{ background: 'var(--track)' }}
                >
                  <div
                    className="h-full w-full origin-left rounded-full"
                    style={{
                      transform: `scaleX(${pct})`,
                      background: b.unlocked ? 'var(--accent)' : 'var(--text-muted)',
                      transition: 'transform 260ms var(--ease-out)'
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Monthly / Yearly Shareable Recap Card Sheet (Code-Split) */}
      {recapOpen && (
        <Suspense fallback={null}>
          <RecapModal
            open={recapOpen}
            logs={logs}
            catalog={catalog}
            settings={settings}
            onClose={() => setRecapOpen(false)}
          />
        </Suspense>
      )}
    </div>
  );
};
