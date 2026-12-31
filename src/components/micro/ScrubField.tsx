import React, { useRef, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { hapticTick } from '../../utils/haptics';

interface ScrubFieldProps {
  label: string;
  unit: string;
  value: number;
  min: number;
  max: number;
  step: number;
  accentColor: string;
  icon?: React.ReactNode;
  helperText?: string;
  onChange: (next: number) => void;
}

/**
 * React Bits–inspired ScrubField:
 * - Drag horizontally anywhere on the track to scrub daily caffeine / sugar targets with step snapping + haptic ticks
 * - Includes 44px − / + buttons for effortless single-tap fine tuning
 * - Marks `data-sheet-no-drag` so scrubbing never fights the parent BottomSheet
 */
export const ScrubField: React.FC<ScrubFieldProps> = ({
  label,
  unit,
  value,
  min,
  max,
  step,
  accentColor,
  icon,
  helperText,
  onChange
}) => {
  const [scrubbing, setScrubbing] = useState(false);
  const dragRef = useRef({
    active: false,
    pointerId: -1,
    startX: 0,
    startVal: value,
    lastEmitted: value
  });

  const clampStep = (raw: number) => {
    const snapped = Math.round(raw / step) * step;
    return Math.max(min, Math.min(max, snapped));
  };

  const pct = Math.max(0, Math.min(1, (value - min) / Math.max(max - min, 1)));

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setScrubbing(true);
    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startVal: value,
      lastEmitted: value
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d.active || e.pointerId !== d.pointerId) return;
    e.stopPropagation();
    const dx = e.clientX - d.startX;
    // ~14px horizontal drag per step for crisp, controlled dialing
    const stepsMoved = Math.round(dx / 14);
    const next = clampStep(d.startVal + stepsMoved * step);
    if (next !== d.lastEmitted) {
      d.lastEmitted = next;
      hapticTick();
      onChange(next);
    }
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d.active || e.pointerId !== d.pointerId) return;
    d.active = false;
    setScrubbing(false);
  };

  return (
    <div className="space-y-2" data-sheet-no-drag>
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-2 font-display text-sm font-bold">
          {icon}
          <span>{label}</span>
        </span>
        <span className="text-[10px] font-medium" style={{ color: 'var(--text-muted)' }}>
          {scrubbing ? 'Scrubbing…' : 'Drag to dial'}
        </span>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-label={`Decrease ${label}`}
          onClick={() => {
            const next = clampStep(value - step);
            if (next !== value) {
              hapticTick();
              onChange(next);
            }
          }}
          className="pressable glass-panel flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl"
        >
          <Minus className="h-4 w-4" />
        </button>

        {/* Horizontal Scrub Surface */}
        <div
          role="slider"
          aria-label={label}
          aria-valuemin={min}
          aria-valuemax={max}
          aria-valuenow={value}
          tabIndex={0}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          style={{
            touchAction: 'none',
            borderColor: scrubbing ? accentColor : 'var(--border)'
          }}
          className="glass-panel relative flex h-11 flex-1 cursor-ew-resize select-none items-center justify-between overflow-hidden rounded-2xl border px-3.5 transition-colors"
        >
          {/* GPU-Accelerated Fill Bar */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 origin-left"
            style={{
              transform: `scaleX(${pct})`,
              background: `color-mix(in srgb, ${accentColor} 22%, transparent)`,
              transition: scrubbing ? 'none' : 'transform 160ms var(--ease-out)'
            }}
          />
          <span className="relative z-10 font-mono text-[10px]" style={{ color: 'var(--text-muted)' }}>
            {min}
          </span>
          <strong
            className="tabular-nums relative z-10 font-mono text-sm font-bold"
            style={{ color: accentColor }}
          >
            {value} {unit}
          </strong>
          <span className="relative z-10 font-mono text-[10px]" style={{ color: 'var(--text-muted)' }}>
            {max}
          </span>
        </div>

        <button
          type="button"
          aria-label={`Increase ${label}`}
          onClick={() => {
            const next = clampStep(value + step);
            if (next !== value) {
              hapticTick();
              onChange(next);
            }
          }}
          className="pressable glass-panel flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl"
        >
          <Plus className="h-4 w-4" />
        </button>
      </div>

      {helperText && (
        <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
          {helperText}
        </p>
      )}
    </div>
  );
};
