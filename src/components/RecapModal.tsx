import React, { useMemo, useState } from 'react';
import { Check, Download, Flame, Share2, Sparkles, X } from 'lucide-react';
import type { ConsumptionLog, DrinkCatalogItem, UserSettings } from '../types/drink';
import { THEME_TOKENS } from '../utils/themeTokens';
import { hapticMedium, hapticTick } from '../utils/haptics';
import {
  computeRecapSummary,
  renderRecapToBlob,
  shareOrSaveRecap,
  type RecapPeriod
} from '../utils/recapCanvas';
import { BottomSheet } from './BottomSheet';
import { RubberSegment } from './micro/RubberSegment';

interface RecapModalProps {
  open: boolean;
  logs: ConsumptionLog[];
  catalog: DrinkCatalogItem[];
  settings: UserSettings;
  onClose: () => void;
}

export const RecapModal: React.FC<RecapModalProps> = ({
  open,
  logs,
  catalog,
  settings,
  onClose
}) => {
  const [period, setPeriod] = useState<RecapPeriod>('month');
  const [exportState, setExportState] = useState<'idle' | 'rendering' | 'done'>('idle');
  const [exportLabel, setExportLabel] = useState<string>('Save / Share Card');

  const summary = useMemo(
    () => computeRecapSummary(period, logs, catalog),
    [period, logs, catalog]
  );

  const theme = THEME_TOKENS[settings.theme];
  const heroAccent = summary.topFlavor?.drink.palette.accent ?? theme.accent;

  const handleSaveShare = async () => {
    if (exportState === 'rendering') return;
    hapticTick();
    setExportState('rendering');
    setExportLabel('Rendering PNG…');
    try {
      const blob = await renderRecapToBlob(summary, theme);
      const outcome = await shareOrSaveRecap(
        blob,
        `voltvault-recap-${summary.fileSlug}.png`,
        `VoltVault · ${summary.periodTitle}`
      );
      hapticMedium();
      setExportState('done');
      setExportLabel(outcome === 'shared' ? 'Shared!' : 'Saved PNG');
      window.setTimeout(() => {
        setExportState('idle');
        setExportLabel('Save / Share Card');
      }, 2200);
    } catch {
      setExportState('idle');
      setExportLabel('Save / Share Card');
    }
  };

  return (
    <BottomSheet
      open={open}
      sheetKey="stats-recap-sheet"
      maxHeightClass="max-h-[90dvh]"
      onClose={onClose}
      header={
        <div className="flex items-center justify-between gap-2">
          {/* Month | Year RubberSegment Switcher */}
          <RubberSegment<RecapPeriod>
            layoutId="recapPeriodPill"
            ariaLabel="Recap period"
            value={period}
            onChange={setPeriod}
            options={[
              { value: 'month', label: 'Month' },
              { value: 'year', label: 'Year' }
            ]}
          />

          <button
            type="button"
            aria-label="Close recap"
            onClick={onClose}
            className="pressable flex h-11 w-11 items-center justify-center rounded-full"
            style={{ background: 'var(--track)' }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      }
    >
      <div className="space-y-4 pb-2">
        {/* Live Apple-Style Shareable Recap Card Preview */}
        <div
          className="relative overflow-hidden rounded-[28px] border p-5"
          style={{
            background: `linear-gradient(155deg, ${theme.stops[0]} 0%, ${theme.stops[1]} 52%, ${theme.stops[2]} 100%)`,
            borderColor: 'var(--border-highlight)'
          }}
        >
          {/* Ambient Flavor Glow */}
          <div
            className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full blur-3xl"
            style={{ background: heroAccent, opacity: theme.light ? 0.22 : 0.28 }}
          />

          <div className="relative z-10 space-y-4">
            {/* Eyebrow + Period Title */}
            <div>
              <div
                className="font-mono text-[10px] font-bold uppercase tracking-[0.18em]"
                style={{ color: heroAccent }}
              >
                VoltVault Recap
              </div>
              <h2 className="display-heading mt-1 text-[24px] font-bold leading-tight">
                {summary.periodTitle}
              </h2>
            </div>

            {/* Hero Top Flavor */}
            {summary.topFlavor ? (
              <div
                className="flex items-center gap-4 rounded-[22px] border p-3.5"
                style={{ background: 'var(--glass)', borderColor: 'var(--border)' }}
              >
                <div className="relative flex h-24 w-16 shrink-0 items-center justify-center">
                  <div
                    className="pointer-events-none absolute inset-1 rounded-full blur-xl"
                    style={{ background: heroAccent, opacity: 0.35 }}
                  />
                  <img
                    src={summary.topFlavor.drink.imageUrl}
                    alt={summary.topFlavor.drink.name}
                    className="relative z-10 h-24 w-16 object-contain drop-shadow-[0_10px_14px_rgba(0,0,0,0.45)]"
                    draggable={false}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div
                    className="font-mono text-[10px] font-bold uppercase tracking-wider"
                    style={{ color: heroAccent }}
                  >
                    Top Flavor
                  </div>
                  <div className="display-heading mt-0.5 line-clamp-2 text-base font-bold leading-snug">
                    {summary.topFlavor.drink.name}
                  </div>
                  <div className="mt-1 flex items-center gap-2 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    <span>{summary.topFlavor.drink.series}</span>
                    <span className="opacity-35">·</span>
                    <span
                      className="tabular-nums rounded-full px-2 py-0.5 font-mono text-[10px] font-bold"
                      style={{ background: heroAccent, color: '#09090B' }}
                    >
                      {summary.topFlavor.count}× logged
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <div
                className="rounded-[22px] border px-4 py-6 text-center text-xs"
                style={{ background: 'var(--glass)', borderColor: 'var(--border)', color: 'var(--text-muted)' }}
              >
                No scans logged in {summary.periodTitle} yet.
              </div>
            )}

            {/* 2×2 High-Contrast Metrics Grid */}
            <div className="grid grid-cols-2 gap-2.5">
              {[
                {
                  label: 'Total Cans',
                  value: summary.totalCans.toLocaleString(),
                  unit: summary.totalCans === 1 ? 'can' : 'cans'
                },
                {
                  label: 'Volume',
                  value: summary.totalLiters.toFixed(1),
                  unit: 'L'
                },
                {
                  label: 'Caffeine',
                  value: summary.totalCaffeineMg.toLocaleString(),
                  unit: 'mg'
                },
                {
                  label: 'Sugar',
                  value: summary.totalSugarG.toLocaleString(),
                  unit: 'g'
                }
              ].map((m) => (
                <div
                  key={m.label}
                  className="rounded-2xl border px-3.5 py-3"
                  style={{ background: 'var(--glass)', borderColor: 'var(--border)' }}
                >
                  <div className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                    {m.label}
                  </div>
                  <div className="tabular-nums mt-1 flex items-baseline gap-1">
                    <strong className="display-heading text-xl font-bold leading-none">
                      {m.value}
                    </strong>
                    <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {m.unit}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {/* Longest Streak + Rarest Unlock */}
            <div className="grid grid-cols-2 gap-2.5">
              <div
                className="rounded-2xl border px-3.5 py-2.5"
                style={{ background: 'var(--glass)', borderColor: 'var(--border)' }}
              >
                <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                  <Flame className="h-3 w-3 text-amber-400" />
                  Longest Streak
                </div>
                <div className="tabular-nums display-heading mt-1 text-base font-bold" style={{ color: 'var(--warn)' }}>
                  {summary.longestStreak} {summary.longestStreak === 1 ? 'day' : 'days'}
                </div>
              </div>

              <div
                className="min-w-0 rounded-2xl border px-3.5 py-2.5"
                style={{ background: 'var(--glass)', borderColor: 'var(--border)' }}
              >
                <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                  <Sparkles className="h-3 w-3" style={{ color: heroAccent }} />
                  Rarest Unlock
                </div>
                <div className="mt-1 truncate text-xs font-bold">
                  {summary.rarestUnlock ? summary.rarestUnlock.drink.name : '—'}
                </div>
                {summary.rarestUnlock && (
                  <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                    {summary.rarestUnlock.drink.rarity}
                  </div>
                )}
              </div>
            </div>

            {/* Proportional Brand Split Bar */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                <span>Brand Split</span>
                <span className="tabular-nums">{summary.brandSplit.length} active</span>
              </div>
              <div
                className="flex h-2.5 w-full overflow-hidden rounded-full"
                style={{ background: 'var(--track)' }}
              >
                {summary.brandSplit.map((slice) => (
                  <div
                    key={slice.brand.id}
                    style={{
                      width: `${(slice.count / Math.max(summary.totalCans, 1)) * 100}%`,
                      background: slice.brand.accentColor
                    }}
                  />
                ))}
              </div>
              {summary.brandSplit.length > 0 && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-medium">
                  {summary.brandSplit.map((slice) => (
                    <span key={slice.brand.id} className="tabular-nums inline-flex items-center gap-1.5">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ background: slice.brand.accentColor }}
                      />
                      <span>{slice.brand.shortName}</span>
                      <span style={{ color: 'var(--text-muted)' }}>{slice.pct}%</span>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Save / Share High-DPI PNG CTA */}
        <button
          type="button"
          onClick={() => void handleSaveShare()}
          disabled={exportState === 'rendering'}
          className="pressable flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl px-5 py-3 font-display text-sm font-bold disabled:opacity-60"
          style={{ background: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
        >
          {exportState === 'done' ? (
            <Check className="h-4 w-4" />
          ) : typeof navigator !== 'undefined' && typeof navigator.share === 'function' ? (
            <Share2 className="h-4 w-4" />
          ) : (
            <Download className="h-4 w-4" />
          )}
          <span>{exportLabel}</span>
        </button>
      </div>
    </BottomSheet>
  );
};
