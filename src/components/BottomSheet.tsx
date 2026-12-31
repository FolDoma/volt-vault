import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, animate, motion, useMotionValue, useTransform } from 'framer-motion';
import { EASE_OUT, SPRING_SHEET, SPRING_SNAP_BACK } from '../utils/motion';
import { useBackHandler } from '../utils/backStack';

interface BottomSheetProps {
  open: boolean;
  sheetKey: string;
  onClose: () => void;
  maxHeightClass?: string;
  header: React.ReactNode;
  children: React.ReactNode;
  scrollResetKey?: string | number | null;
}

function projectMomentum(velocityPxPerSec: number, decelerationRate = 0.994): number {
  return ((velocityPxPerSec / 1000) * decelerationRate) / (1 - decelerationRate);
}

/**
 * Natural Swipe-Down-Anywhere Bottom Sheet (gestures + apple-design + mobile-native):
 * - Dragging downward from ANYWHERE on the sheet tracks the finger 1:1 and dismisses on release/flick
 *   whenever the inner scroll container is at `scrollTop === 0`.
 * - If scrolled down inside the sheet, dragging scrolls content normally first, then hands off
 *   seamlessly to sheet dismissal once back at the top.
 * - Interactive controls marked with `data-sheet-no-drag` (2.5D sticker tilt, range sliders) keep full ownership.
 * - Freeze-proof exit: overlay immediately drops to `pointer-events: none` on exit.
 */
export const BottomSheet: React.FC<BottomSheetProps> = ({
  open,
  sheetKey,
  onClose,
  maxHeightClass = 'max-h-[88dvh]',
  header,
  children,
  scrollResetKey
}) => {
  const sheetRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const y = useMotionValue(0);
  const backdropOpacity = useTransform(y, [0, 340], [1, 0]);

  // Every open BottomSheet automatically participates in Android's LIFO back stack
  useBackHandler(open, () => onCloseRef.current());

  useEffect(() => {
    if (open) {
      y.set(0);
      if (scrollRef.current) scrollRef.current.scrollTop = 0;
    }
  }, [open, scrollResetKey, y]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  // Unified native touch + mouse drag-anywhere-to-dismiss with seamless scrollTop===0 handoff
  useEffect(() => {
    if (!open) return;
    const sheetEl = sheetRef.current;
    if (!sheetEl) return;

    type Mode = 'idle' | 'undecided' | 'drag' | 'scroll';
    let mode: Mode = 'idle';
    let startX = 0;
    let startY = 0;
    let dragOriginY = 0;
    let lastY = 0;
    let lastT = 0;
    let velocity = 0;
    let inHeader = false;
    let mouseDown = false;

    const finishDrag = (cancelled: boolean) => {
      const currentY = y.get();
      const rested = performance.now() - lastT > 55;
      const v = cancelled || rested ? 0 : velocity;
      const flickedBack = v < -180;
      const projectedY = currentY + projectMomentum(v);
      const shouldDismiss =
        !cancelled &&
        !flickedBack &&
        (currentY > 110 || (v > 420 && projectedY > 190));

      if (shouldDismiss) {
        onCloseRef.current();
      } else {
        animate(y, 0, { ...SPRING_SNAP_BACK, velocity: v });
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-sheet-no-drag]')) {
        mode = 'idle';
        return;
      }
      const t = e.touches[0];
      mode = 'undecided';
      startX = t.clientX;
      startY = t.clientY;
      lastY = t.clientY;
      lastT = performance.now();
      velocity = 0;
      inHeader = Boolean(target?.closest('[data-sheet-header]'));
    };

    const onTouchMove = (e: TouchEvent) => {
      if (mode === 'idle' || e.touches.length !== 1) return;
      const t = e.touches[0];
      const dx = t.clientX - startX;
      const dy = t.clientY - startY;
      const atTop = (scrollRef.current?.scrollTop ?? 0) <= 0;

      if (mode === 'undecided') {
        if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
        if (Math.abs(dx) > Math.abs(dy)) {
          mode = 'scroll';
          return;
        }
        if (dy > 0 && (inHeader || atTop)) {
          mode = 'drag';
          dragOriginY = t.clientY - y.get();
        } else {
          mode = 'scroll';
        }
      } else if (mode === 'scroll') {
        // Seamless handoff if user scrolled back to top and keeps pulling downward
        if (atTop && t.clientY > lastY + 2) {
          mode = 'drag';
          dragOriginY = t.clientY - y.get();
        }
      }

      if (mode === 'drag') {
        e.preventDefault();
        const now = performance.now();
        const dt = Math.max(now - lastT, 8);
        const stepY = t.clientY - lastY;
        velocity = (stepY / dt) * 1000;
        lastY = t.clientY;
        lastT = now;

        const raw = t.clientY - dragOriginY;
        y.set(raw < 0 ? raw * 0.08 : raw);
      } else {
        lastY = t.clientY;
        lastT = performance.now();
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (mode === 'drag') {
        finishDrag(e.type === 'touchcancel');
      }
      mode = 'idle';
    };

    // Desktop mouse fallback when dragging the sheet header or top area
    const onMouseDown = (e: MouseEvent) => {
      if (e.button !== 0) return;
      const target = e.target as HTMLElement | null;
      if (
        target?.closest('[data-sheet-no-drag]') ||
        target?.closest('button, a, input, select, textarea')
      ) {
        return;
      }
      const atTop = (scrollRef.current?.scrollTop ?? 0) <= 0;
      if (!target?.closest('[data-sheet-header]') && !atTop) return;
      mouseDown = true;
      mode = 'undecided';
      startX = e.clientX;
      startY = e.clientY;
      lastY = e.clientY;
      lastT = performance.now();
      velocity = 0;
    };

    const onMouseMove = (e: MouseEvent) => {
      if (!mouseDown) return;
      const dy = e.clientY - startY;
      if (mode === 'undecided') {
        if (dy > 6) {
          mode = 'drag';
          dragOriginY = e.clientY - y.get();
        } else if (dy < -6) {
          mouseDown = false;
          mode = 'idle';
          return;
        }
      }
      if (mode === 'drag') {
        const now = performance.now();
        const dt = Math.max(now - lastT, 8);
        velocity = ((e.clientY - lastY) / dt) * 1000;
        lastY = e.clientY;
        lastT = now;
        const raw = e.clientY - dragOriginY;
        y.set(raw < 0 ? raw * 0.08 : raw);
      }
    };

    const onMouseUp = () => {
      if (!mouseDown) return;
      mouseDown = false;
      if (mode === 'drag') finishDrag(false);
      mode = 'idle';
    };

    sheetEl.addEventListener('touchstart', onTouchStart, { passive: true });
    sheetEl.addEventListener('touchmove', onTouchMove, { passive: false });
    sheetEl.addEventListener('touchend', onTouchEnd, { passive: true });
    sheetEl.addEventListener('touchcancel', onTouchEnd, { passive: true });
    sheetEl.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);

    return () => {
      sheetEl.removeEventListener('touchstart', onTouchStart);
      sheetEl.removeEventListener('touchmove', onTouchMove);
      sheetEl.removeEventListener('touchend', onTouchEnd);
      sheetEl.removeEventListener('touchcancel', onTouchEnd);
      sheetEl.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, [open, y]);

  const sheetNode = (
    <AnimatePresence>
      {open && (
        <motion.div
          key={sheetKey}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, pointerEvents: 'none' }}
          transition={{ duration: 0.2, ease: EASE_OUT }}
          className="fixed inset-0 z-[55] flex items-end justify-center"
        >
          {/* Dimming Backdrop (z-50 layer, strictly above z-40 navbar) */}
          <motion.div
            style={{ opacity: backdropOpacity }}
            onClick={onClose}
            className="absolute inset-0 z-0 bg-black/72"
          />

          {/* Swipe-Down-Anywhere Sheet Shell (z-[60] layer, strictly above backdrop & navbar) */}
          <motion.div
            ref={sheetRef}
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={SPRING_SHEET}
            style={{ y, borderColor: 'var(--border)' }}
            className={`glass-panel-strong relative z-[60] flex ${maxHeightClass} w-full max-w-md flex-col overflow-hidden rounded-t-[32px] border-t shadow-[0_-20px_60px_rgba(0,0,0,0.65)]`}
          >
            {/* Header Zone (Always drags down immediately) */}
            <div data-sheet-header className="shrink-0 px-5 pb-2 pt-3">
              <div className="mb-2.5 flex justify-center" aria-hidden="true">
                <div
                  className="h-1.5 w-11 rounded-full"
                  style={{ background: 'var(--track)' }}
                />
              </div>
              {header}
            </div>

            {/* Scrollable Body (Scrolls normally; generous bottom padding clears gesture bar & keyboard) */}
            <div
              ref={scrollRef}
              style={{
                paddingBottom: 'calc(2.5rem + env(safe-area-inset-bottom, 0px))'
              }}
              className="modal-scroll min-h-0 flex-1 overflow-y-auto px-5 pt-1"
            >
              {children}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  if (typeof document === 'undefined') return sheetNode;
  return createPortal(sheetNode, document.body);
};
