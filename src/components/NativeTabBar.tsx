import React, { useCallback, useEffect, useRef } from 'react';
import { BarChart3, CalendarDays, Layers, ScanBarcode } from 'lucide-react';

export type NavTabKey = 'vault' | 'scan' | 'stats' | 'calendar';

interface NativeTabBarProps {
  activeTab: NavTabKey;
  onSelect: (tab: NavTabKey) => void;
}

const TABS: {
  key: NavTabKey;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}[] = [
  { key: 'vault', label: 'Vault', Icon: Layers },
  { key: 'scan', label: 'Scan', Icon: ScanBarcode },
  { key: 'stats', label: 'Stats', Icon: BarChart3 },
  { key: 'calendar', label: 'Calendar', Icon: CalendarDays }
];

/**
 * Native Floating Bottom Tab Bar (mobile-native + gestures + emil-design-eng):
 * - Clean floating glass pill with generous safe-area clearance (no stray handle bar above Android's system pill)
 * - Entire nav pill is directly swipeable: 1:1 `translate3d` DOM writes with `transition: none` and ZERO React re-renders during drag
 * - Velocity-projected snap to nearest tab on release (`220ms var(--ease-out)`), with instant 48px tap-to-switch
 */
export const NativeTabBar: React.FC<NativeTabBarProps> = ({ activeTab, onSelect }) => {
  const trackRef = useRef<HTMLDivElement>(null);
  const pillRef = useRef<HTMLSpanElement>(null);
  const buttonRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const slotWidthRef = useRef<number>(84);

  const activeIdx = Math.max(0, TABS.findIndex((t) => t.key === activeTab));

  const dragRef = useRef({
    active: false,
    isScrubbing: false,
    suppressNextClick: false,
    pointerId: -1,
    startX: 0,
    startPillX: 0,
    currentX: 0,
    lastX: 0,
    lastT: 0,
    velocityX: 0,
    highlightedIdx: activeIdx
  });

  const applyPillTransform = useCallback((x: number, animateTransition: boolean) => {
    const pill = pillRef.current;
    if (!pill) return;
    const reduce =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    pill.style.transition =
      animateTransition && !reduce ? 'transform 220ms var(--ease-out)' : 'none';
    pill.style.transform = `translate3d(${x}px, 0, 0)`;
    dragRef.current.currentX = x;
  }, []);

  const applyHighlightColors = useCallback((idx: number) => {
    dragRef.current.highlightedIdx = idx;
    buttonRefs.current.forEach((btn, i) => {
      if (!btn) return;
      btn.style.color = i === idx ? 'var(--cta-fg)' : 'var(--text-muted)';
    });
  }, []);

  // Measure slot width and position pill cleanly on mount, resize, or activeTab change
  useEffect(() => {
    const syncLayout = (animateMove: boolean) => {
      const track = trackRef.current;
      const pill = pillRef.current;
      if (!track || !pill) return;
      const w = track.clientWidth / TABS.length;
      slotWidthRef.current = w;
      pill.style.width = `${w}px`;
      if (!dragRef.current.isScrubbing) {
        applyPillTransform(activeIdx * w, animateMove);
        applyHighlightColors(activeIdx);
      }
    };

    syncLayout(true);
    const onResize = () => syncLayout(false);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [activeIdx, applyPillTransform, applyHighlightColors]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current.active) return;
    const w = slotWidthRef.current;
    const baseX = activeIdx * w;
    dragRef.current = {
      active: true,
      isScrubbing: false,
      suppressNextClick: false,
      pointerId: e.pointerId,
      startX: e.clientX,
      startPillX: baseX,
      currentX: baseX,
      lastX: e.clientX,
      lastT: performance.now(),
      velocityX: 0,
      highlightedIdx: activeIdx
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d.active || e.pointerId !== d.pointerId) return;

    const dx = e.clientX - d.startX;
    if (!d.isScrubbing && Math.abs(dx) > 8) {
      d.isScrubbing = true;
      d.suppressNextClick = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    if (!d.isScrubbing) return;

    const now = performance.now();
    const dt = Math.max(now - d.lastT, 8);
    d.velocityX = ((e.clientX - d.lastX) / dt) * 1000;
    d.lastX = e.clientX;
    d.lastT = now;

    const w = slotWidthRef.current;
    const maxX = (TABS.length - 1) * w;
    const rawX = d.startPillX + dx;

    // 1:1 tracking with gentle rubber-band at left/right boundaries
    let nextX = rawX;
    if (rawX < 0) nextX = rawX * 0.22;
    else if (rawX > maxX) nextX = maxX + (rawX - maxX) * 0.22;

    applyPillTransform(nextX, false);

    const hoveredIdx = Math.max(0, Math.min(TABS.length - 1, Math.round(nextX / w)));
    if (hoveredIdx !== d.highlightedIdx) {
      navigator.vibrate?.(5);
      applyHighlightColors(hoveredIdx);
    }
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d.active || e.pointerId !== d.pointerId) return;
    const wasScrubbing = d.isScrubbing;
    d.active = false;
    d.isScrubbing = false;

    if (!wasScrubbing) return;

    const w = slotWidthRef.current;
    const maxX = (TABS.length - 1) * w;
    const cancelled = e.type === 'pointercancel';
    const rested = performance.now() - d.lastT > 55;
    const vx = cancelled || rested ? 0 : d.velocityX;
    const projectedX = Math.max(0, Math.min(maxX, d.currentX + vx * 0.1));
    const targetIdx = cancelled
      ? activeIdx
      : Math.max(0, Math.min(TABS.length - 1, Math.round(projectedX / w)));

    applyPillTransform(targetIdx * w, true);
    applyHighlightColors(targetIdx);

    if (targetIdx !== activeIdx) {
      navigator.vibrate?.(8);
      onSelect(TABS[targetIdx].key);
    }

    // Clear click suppression after pointerup finishes bubbling
    requestAnimationFrame(() => {
      dragRef.current.suppressNextClick = false;
    });
  };

  return (
    <div className="tab-bar-safe pointer-events-none fixed left-0 right-0 z-40 flex flex-col items-center px-4">
      <nav
        aria-label="Primary navigation"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        style={{ touchAction: 'pan-y' }}
        className="glass-panel-strong pointer-events-auto w-full max-w-[360px] rounded-[28px] p-1.5 shadow-[0_14px_38px_rgba(0,0,0,0.46)] select-none"
      >
        <div ref={trackRef} className="relative grid grid-cols-4 items-center">
          {/* 1:1 Direct-Transform Active Pill (Zero React Re-Renders During Drag) */}
          <span
            ref={pillRef}
            aria-hidden="true"
            className="pointer-events-none absolute bottom-0 left-0 top-0 rounded-[22px]"
            style={{
              background: 'var(--cta-bg)',
              transform: 'translate3d(0px, 0, 0)',
              willChange: 'transform'
            }}
          />

          {TABS.map(({ key, label, Icon }, idx) => {
            const active = activeIdx === idx;
            return (
              <button
                key={key}
                ref={(el) => {
                  buttonRefs.current[idx] = el;
                }}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => {
                  if (dragRef.current.suppressNextClick) return;
                  navigator.vibrate?.(8);
                  onSelect(key);
                }}
                className="pressable relative z-10 flex min-h-[48px] min-w-[44px] flex-col items-center justify-center gap-0.5 rounded-[22px] px-2 py-1.5 transition-colors duration-150"
                style={{
                  color: active ? 'var(--cta-fg)' : 'var(--text-muted)'
                }}
              >
                <Icon className="h-[19px] w-[19px]" />
                <span className="text-[10px] font-semibold leading-none tracking-tight">
                  {label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
