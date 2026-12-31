import React, { useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { hapticTick } from '../../utils/haptics';

export interface RubberSegmentOption<T extends string> {
  value: T;
  label: string;
  icon?: React.ReactNode;
}

interface RubberSegmentProps<T extends string> {
  options: readonly RubberSegmentOption<T>[];
  value: T;
  onChange: (next: T) => void;
  layoutId: string;
  ariaLabel: string;
  compact?: boolean;
}

/**
 * React Bits–inspired RubberSegment:
 * - Elastic rubber thumb stretches horizontally during travel and squashes slightly on landing
 * - GPU-only transform + layout spring; degrades to crisp crossfade under reduced-motion
 */
export function RubberSegment<T extends string>({
  options,
  value,
  onChange,
  layoutId,
  ariaLabel,
  compact = false
}: RubberSegmentProps<T>) {
  const reduce = useReducedMotion();
  const [stretchKey, setStretchKey] = useState(0);
  const lastValueRef = useRef(value);

  const handlePick = (next: T) => {
    if (next === value) return;
    hapticTick();
    lastValueRef.current = next;
    setStretchKey((k) => k + 1);
    onChange(next);
  };

  return (
    <div
      className="glass-panel flex shrink-0 items-center rounded-full p-0.5 text-[11px] font-semibold"
      role="tablist"
      aria-label={ariaLabel}
    >
      {options.map((opt) => {
        const isActive = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => handlePick(opt.value)}
            className={`pressable relative inline-flex min-h-[34px] items-center justify-center gap-1 rounded-full ${
              compact ? 'px-2.5 py-1' : 'px-3.5 py-1.5'
            }`}
            style={{ color: isActive ? 'var(--cta-fg)' : 'var(--text-muted)' }}
          >
            {isActive && (
              <motion.span
                layoutId={layoutId}
                key={reduce ? 'static' : `${layoutId}-${stretchKey}`}
                initial={reduce ? false : { scaleX: 1.14, scaleY: 0.88 }}
                animate={{ scaleX: 1, scaleY: 1 }}
                transition={
                  reduce
                    ? { duration: 0.14 }
                    : {
                        layout: { type: 'spring', bounce: 0.24, duration: 0.34 },
                        scaleX: { type: 'spring', bounce: 0.32, duration: 0.32 },
                        scaleY: { type: 'spring', bounce: 0.32, duration: 0.32 }
                      }
                }
                className="absolute inset-0 rounded-full"
                style={{ background: 'var(--cta-bg)' }}
              />
            )}
            {opt.icon && <span className="relative z-10 flex items-center">{opt.icon}</span>}
            <span className="relative z-10">{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
