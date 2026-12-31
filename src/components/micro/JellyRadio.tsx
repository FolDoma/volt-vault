import React from 'react';
import { motion, useReducedMotion, type MotionStyle } from 'framer-motion';
import { hapticTick } from '../../utils/haptics';

export interface JellyRadioOption<T extends string> {
  value: T;
  label: string;
  dotColor?: string;
}

interface JellyRadioProps<T extends string> {
  options: readonly JellyRadioOption<T>[];
  value: T;
  onChange: (next: T) => void;
  ariaLabel: string;
  variant?: 'primary' | 'subtle';
}

/**
 * React Bits–inspired JellyRadio:
 * - Active pill swells cleanly on a spring (`scale` jelly settle) with immediate `:active` press squash
 * - Pure `transform` + color transition, touch-action: pan-x scroll strip friendly
 */
export function JellyRadio<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  variant = 'primary'
}: JellyRadioProps<T>) {
  const reduce = useReducedMotion();

  return (
    <div
      className="scroll-strip no-scrollbar flex w-full items-center gap-1.5 overflow-x-auto pb-0.5"
      role="radiogroup"
      aria-label={ariaLabel}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        const style: MotionStyle =
          variant === 'primary'
            ? active
              ? { background: 'var(--cta-bg)', color: 'var(--cta-fg)' }
              : {
                  background: 'var(--surface-pill)',
                  color: 'var(--text-muted)',
                  border: '1px solid var(--surface-pill-border)'
                }
            : active
              ? {
                  background: 'var(--glass-strong)',
                  color: 'var(--text)',
                  border: '1px solid var(--border-highlight)'
                }
              : {
                  background: 'var(--surface-pill)',
                  color: 'var(--text-muted)',
                  border: '1px solid var(--surface-pill-border)'
                };

        return (
          <motion.button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => {
              if (!active) hapticTick();
              onChange(opt.value);
            }}
            animate={
              reduce
                ? undefined
                : active
                  ? { scale: [0.95, 1.05, 1] }
                  : { scale: 1 }
            }
            transition={{ type: 'spring', bounce: 0.34, duration: 0.32 }}
            whileTap={reduce ? undefined : { scale: 0.94 }}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full text-xs transition-colors duration-150 ${
              variant === 'primary'
                ? 'min-h-[36px] px-3.5 py-1.5 font-semibold'
                : 'min-h-[32px] px-3 py-1 font-medium'
            }`}
            style={style}
          >
            {opt.dotColor && (
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ background: opt.dotColor }}
                aria-hidden="true"
              />
            )}
            <span>{opt.label}</span>
          </motion.button>
        );
      })}
    </div>
  );
}
