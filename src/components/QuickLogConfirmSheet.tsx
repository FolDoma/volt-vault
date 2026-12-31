import React from 'react';
import { Plus, X, Zap } from 'lucide-react';
import type { UnlockedDrinkState } from '../types/drink';
import { getBrandMeta } from '../data/brands';
import { BottomSheet } from './BottomSheet';

interface QuickLogConfirmSheetProps {
  open: boolean;
  favorite: UnlockedDrinkState | null;
  onClose: () => void;
  onConfirm: (drinkId: string) => void;
}

/**
 * Native App Shortcut Confirmation Sheet (`voltvault://quick-log`):
 * - Triggered when launching from Android's "Log Favorite" home-screen shortcut
 * - 1-tap confirm logs the #1 most-logged drink with light haptic + Undo toast
 */
export const QuickLogConfirmSheet: React.FC<QuickLogConfirmSheetProps> = ({
  open,
  favorite,
  onClose,
  onConfirm
}) => {
  const brand = favorite ? getBrandMeta(favorite.drink.brand) : null;
  const accent = favorite?.drink.palette.accent ?? 'var(--accent)';

  return (
    <BottomSheet
      open={open && Boolean(favorite)}
      sheetKey="shortcut-quick-log-sheet"
      maxHeightClass="max-h-[68dvh]"
      onClose={onClose}
      header={
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-wider" style={{ color: accent }}>
            <Zap className="h-3.5 w-3.5" />
            <span>Quick-Log Favorite</span>
          </div>
          <button
            type="button"
            aria-label="Cancel quick log"
            onClick={onClose}
            className="pressable flex h-11 w-11 items-center justify-center rounded-full"
            style={{ background: 'var(--track)' }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      }
    >
      {favorite && (
        <div className="space-y-4 pb-2">
          <div className="glass-panel flex items-center gap-4 rounded-[24px] p-4">
            <div className="relative flex h-24 w-16 shrink-0 items-center justify-center">
              <div
                className="pointer-events-none absolute inset-1 rounded-full blur-xl"
                style={{ background: accent, opacity: 0.3 }}
              />
              <img
                src={favorite.drink.imageUrl}
                alt={favorite.drink.name}
                className="relative z-10 h-24 w-16 object-contain drop-shadow-[0_10px_14px_rgba(0,0,0,0.45)]"
                draggable={false}
              />
            </div>

            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-semibold" style={{ color: accent }}>
                #1 Most Logged · {favorite.count.toLocaleString()}×
              </div>
              <h2 className="display-heading mt-0.5 line-clamp-2 text-lg font-bold leading-snug">
                {favorite.drink.name}
              </h2>
              <div
                className="tabular-nums mt-1 flex flex-wrap items-center gap-x-1.5 text-xs"
                style={{ color: 'var(--text-muted)' }}
              >
                {brand && <span>{brand.shortName}</span>}
                <span className="opacity-35">·</span>
                <span>{favorite.drink.caffeineMg} mg caffeine</span>
                <span className="opacity-35">·</span>
                <span>{favorite.drink.sugarG} g sugar</span>
              </div>
            </div>
          </div>

          <div className="flex gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="pressable glass-panel min-h-[48px] flex-1 rounded-2xl px-4 py-3 text-sm font-semibold"
              style={{ color: 'var(--text-muted)' }}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onConfirm(favorite.drink.id);
                onClose();
              }}
              className="pressable flex min-h-[48px] flex-[2] items-center justify-center gap-1.5 rounded-2xl px-5 py-3 font-display text-sm font-bold"
              style={{ background: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
            >
              <Plus className="h-4 w-4" />
              <span>Log +1 Can</span>
            </button>
          </div>
        </div>
      )}
    </BottomSheet>
  );
};
