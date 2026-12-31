import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Barcode, Bookmark, Plus, ScanBarcode, Sparkles, X } from 'lucide-react';
import type { MasteryTier, UnlockedDrinkState } from '../types/drink';
import { MASTERY_THRESHOLDS } from '../utils/progression';
import { EASE_OUT } from '../utils/motion';
import { getBrandMeta } from '../data/brands';
import { BottomSheet } from './BottomSheet';
import { DieCutSticker } from './DieCutSticker';
import { RarityBadge } from './RarityBadge';

interface CanDetailSheetProps {
  state: UnlockedDrinkState | null;
  isLight: boolean;
  isHunted?: boolean;
  onToggleHunt?: (drinkId: string) => void;
  onClose: () => void;
  onQuickLog: (drinkId: string) => void;
  onOpenScanner: () => void;
}

const TIERS: { id: MasteryTier; label: string }[] = [
  { id: 'standard', label: 'Vinyl' },
  { id: 'chrome', label: 'Metallic' },
  { id: 'gold', label: 'Gold' },
  { id: 'holo', label: 'Holo' }
];

export const CanDetailSheet: React.FC<CanDetailSheetProps> = ({
  state,
  isLight,
  isHunted = false,
  onToggleHunt,
  onClose,
  onQuickLog,
  onOpenScanner
}) => {
  const [previewTier, setPreviewTier] = useState<MasteryTier>(state?.mastery ?? 'standard');
  const [xpPopId, setXpPopId] = useState(0);

  useEffect(() => {
    if (state) setPreviewTier(state.mastery);
  }, [state?.drink.id, state?.mastery]);

  const handleLog = () => {
    if (!state) return;
    navigator.vibrate?.(14);
    setXpPopId((n) => n + 1);
    onQuickLog(state.drink.id);
  };

  return (
    <BottomSheet
      open={Boolean(state)}
      sheetKey="can-detail-sheet-overlay"
      scrollResetKey={state?.drink.id ?? null}
      maxHeightClass="max-h-[92dvh]"
      onClose={onClose}
      header={
        state && (
          <div className="flex items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="glass-panel inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold">
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ background: getBrandMeta(state.drink.brand).accentColor }}
                />
                {getBrandMeta(state.drink.brand).shortName}
              </span>
              <RarityBadge rarity={state.drink.rarity} light={isLight} />
              <span className="glass-panel rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold">
                {state.drink.series} · {state.drink.volumeMl} ml
              </span>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close sticker inspector"
              className="pressable flex h-11 w-11 items-center justify-center rounded-full"
              style={{ background: 'var(--track)' }}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )
      }
    >
      {state && (
        <>
          {/* Interactive 2.5D Tilt & Specular Shine Die-Cut Sticker (marked data-sheet-no-drag internally) */}
          <DieCutSticker
            drink={state.drink}
            mastery={previewTier}
            locked={!state.unlocked}
            size="lg"
            interactive
          />

          {/* Sticker Finish Mastery Selector */}
          <div className="mt-4">
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span className="font-medium" style={{ color: 'var(--text-muted)' }}>
                Sticker finish
              </span>
              <span
                className="tabular-nums font-mono text-[11px] font-semibold"
                style={{ color: state.drink.palette.accent }}
              >
                {state.nextMasteryTarget
                  ? `${state.count} / ${state.nextMasteryTarget} scans to upgrade`
                  : 'Max Holo unlocked'}
              </span>
            </div>

            <div className="glass-panel grid grid-cols-4 gap-1 rounded-2xl p-1">
              {TIERS.map((t) => {
                const tierUnlocked = state.count >= MASTERY_THRESHOLDS[t.id];
                const active = previewTier === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      navigator.vibrate?.(6);
                      setPreviewTier(t.id);
                    }}
                    className="pressable relative min-h-[38px] rounded-xl py-1.5 text-center font-display text-xs font-semibold"
                    style={{
                      color: active ? 'var(--cta-fg)' : 'var(--text)',
                      opacity: tierUnlocked || active ? 1 : 0.5
                    }}
                  >
                    {active && (
                      <motion.span
                        layoutId="sheetFinishPill"
                        transition={{ duration: 0.2, ease: EASE_OUT }}
                        className="absolute inset-0 rounded-xl"
                        style={{ background: 'var(--cta-bg)' }}
                      />
                    )}
                    <span className="relative z-10">
                      {t.label}
                      {!tierUnlocked && (
                        <span className="ml-1 font-mono text-[9px] opacity-70">
                          {MASTERY_THRESHOLDS[t.id]}x
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Drink Title & Flavor Notes */}
          <div className="mt-4 min-w-0">
            <h2 className="display-heading text-xl font-bold leading-snug [overflow-wrap:anywhere]">
              {state.drink.name}
            </h2>
            <p
              className="mt-1.5 text-xs leading-relaxed [overflow-wrap:anywhere]"
              style={{ color: 'var(--text-muted)' }}
            >
              {state.drink.flavorProfile}
            </p>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {state.drink.flavorTags.map((tag) => (
                <span
                  key={tag}
                  className="glass-panel rounded-full px-2.5 py-1 text-[11px] font-medium"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {tag}
                </span>
              ))}
            </div>
          </div>

          {/* Tabular Nutrition & Scan Count Strip */}
          <div className="glass-panel mt-4 grid grid-cols-3 divide-x divide-white/10 rounded-2xl py-3 text-center">
            <div>
              <strong className="tabular-nums display-heading block text-lg font-bold">
                {state.drink.caffeineMg} mg
              </strong>
              <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Caffeine
              </span>
            </div>
            <div>
              <strong className="tabular-nums display-heading block text-lg font-bold">
                {state.drink.sugarG} g
              </strong>
              <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Sugar
              </span>
            </div>
            <div>
              <strong className="tabular-nums display-heading block text-lg font-bold">
                {state.count.toLocaleString()}x
              </strong>
              <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {state.count === 1 ? 'Scan' : 'Scans'}
              </span>
            </div>
          </div>

          {/* Specialty & Barcode */}
          <div className="glass-panel mt-3 space-y-2 rounded-2xl p-3.5 text-xs">
            <div className="flex items-start gap-2">
              <Sparkles
                className="mt-0.5 h-4 w-4 shrink-0"
                style={{ color: state.drink.palette.accent }}
              />
              <div>
                <div className="font-semibold">Specialty</div>
                <div style={{ color: 'var(--text-muted)' }}>{state.drink.specialty}</div>
              </div>
            </div>
            <div
              className="flex items-center justify-between border-t pt-2"
              style={{ borderColor: 'var(--border)' }}
            >
              <span className="inline-flex items-center gap-1.5" style={{ color: 'var(--text-muted)' }}>
                <Barcode className="h-4 w-4" /> EAN-13
              </span>
              <strong className="tabular-nums font-mono text-[11px]">
                {state.drink.barcodes.length > 0
                  ? `${state.drink.barcodes[0]}${state.drink.barcodes.length > 1 ? ` (+${state.drink.barcodes.length - 1})` : ''}`
                  : 'Scan to bind'}
              </strong>
            </div>
          </div>

          {/* Primary CTA + Floating XP Pop */}
          <div className="relative mt-4">
            <AnimatePresence>
              {xpPopId > 0 && (
                <motion.div
                  key={xpPopId}
                  initial={{ opacity: 0, y: 4, scale: 0.92 }}
                  animate={{ opacity: [0, 1, 0], y: -36, scale: 1.04 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.7, ease: EASE_OUT }}
                  className="pointer-events-none absolute -top-3 right-5 z-20 rounded-full px-2.5 py-0.5 font-mono text-xs font-bold"
                  style={{ background: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
                >
                  +45 XP
                </motion.div>
              )}
            </AnimatePresence>

            {state.unlocked ? (
              <button
                type="button"
                onClick={handleLog}
                className="pressable flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full py-3 font-display text-sm font-bold"
                style={{ background: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
              >
                <Plus className="h-4 w-4" /> Log can
              </button>
            ) : (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenScanner();
                  }}
                  className="pressable flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full py-3 font-display text-sm font-bold"
                  style={{ background: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
                >
                  <ScanBarcode className="h-4 w-4" /> Scan barcode to unlock
                </button>

                {onToggleHunt && (
                  <button
                    type="button"
                    aria-pressed={isHunted}
                    onClick={() => onToggleHunt(state.drink.id)}
                    className="pressable glass-panel flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full py-2.5 font-display text-xs font-bold transition-colors"
                    style={
                      isHunted
                        ? {
                            borderColor: 'var(--warn)',
                            color: 'var(--warn)',
                            background: 'var(--glass-strong)'
                          }
                        : { color: 'var(--text)' }
                    }
                  >
                    <Bookmark
                      className="h-4 w-4"
                      fill={isHunted ? 'currentColor' : 'none'}
                    />
                    <span>{isHunted ? 'Hunting · on your Hunt List' : 'Mark as Hunting'}</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </>
      )}
    </BottomSheet>
  );
};
