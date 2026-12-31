import React, { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Plus, RotateCcw } from 'lucide-react';
import { hapticTick } from '../../utils/haptics';

interface FuseButtonProps {
  drinkName: string;
  caffeineMg: number;
  imageUrl: string;
  accentColor: string;
  fuseDurationMs?: number;
  onLog: () => Promise<number | undefined>;
  onUndo: (logId: number) => void;
}

/**
 * React Bits–inspired FuseButton for Quick-Log Favorites:
 * - Tap logs immediately with light haptic feedback and enters a brief burning-fuse Undo state right on the button
 * - GPU-only `scaleX` fuse bar burns smoothly from 1 → 0; tapping again before it expires undoes that exact log
 */
export const FuseButton: React.FC<FuseButtonProps> = ({
  drinkName,
  caffeineMg,
  imageUrl,
  accentColor,
  fuseDurationMs = 3800,
  onLog,
  onUndo
}) => {
  const reduce = useReducedMotion();
  const [armedLogId, setArmedLogId] = useState<number | null>(null);
  const [fuseKey, setFuseKey] = useState(0);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const clearFuse = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setArmedLogId(null);
  };

  const handlePress = async () => {
    if (armedLogId !== null) {
      const idToUndo = armedLogId;
      clearFuse();
      hapticTick();
      onUndo(idToUndo);
      return;
    }

    hapticTick();
    const createdId = await onLog();
    if (createdId !== undefined) {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      setArmedLogId(createdId);
      setFuseKey((k) => k + 1);
      timerRef.current = window.setTimeout(() => {
        setArmedLogId(null);
        timerRef.current = null;
      }, fuseDurationMs);
    }
  };

  const isArmed = armedLogId !== null;

  return (
    <button
      type="button"
      onClick={() => void handlePress()}
      className="pressable glass-panel relative flex min-h-[48px] shrink-0 items-center gap-2 overflow-hidden rounded-full py-1.5 pl-2.5 pr-2 text-left"
      style={{
        borderColor: isArmed ? accentColor : 'var(--border)'
      }}
    >
      {/* Burning-Fuse GPU Progress Bar */}
      {isArmed && (
        <motion.span
          key={fuseKey}
          aria-hidden="true"
          initial={{ scaleX: 1 }}
          animate={{ scaleX: 0 }}
          transition={{ duration: reduce ? 0.01 : fuseDurationMs / 1000, ease: 'linear' }}
          className="pointer-events-none absolute inset-0 origin-left"
          style={{
            background: `color-mix(in srgb, ${accentColor} 22%, transparent)`
          }}
        />
      )}

      <img
        src={imageUrl}
        alt={drinkName}
        loading="lazy"
        decoding="async"
        className="relative z-10 h-7 w-5 shrink-0 object-contain"
        draggable={false}
      />

      <div className="relative z-10 max-w-[114px] min-w-0">
        <div className="truncate text-xs font-semibold leading-tight">
          {isArmed ? 'Logged · Tap Undo' : drinkName}
        </div>
        <div
          className="tabular-nums text-[10px] leading-tight"
          style={{ color: isArmed ? accentColor : 'var(--text-muted)' }}
        >
          {isArmed ? drinkName : `${caffeineMg} mg`}
        </div>
      </div>

      <span
        className="relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full"
        style={{
          background: isArmed
            ? accentColor
            : `color-mix(in srgb, ${accentColor} 20%, transparent)`,
          color: isArmed ? '#09090B' : accentColor
        }}
      >
        {isArmed ? <RotateCcw className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
      </span>
    </button>
  );
};
