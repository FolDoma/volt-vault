import React from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { RotateCcw, Sparkles } from 'lucide-react';
import { EASE_OUT } from '../../utils/motion';
import { hapticTick } from '../../utils/haptics';

export interface SwipeToastData {
  id: number;
  message: string;
  highlight?: string;
  tone?: 'default' | 'achievement' | 'undo';
  actionLabel?: string;
  onAction?: () => void;
}

interface SwipeToastProps {
  toast: SwipeToastData | null;
  onDismiss: () => void;
}

/**
 * React Bits–inspired SwipeToast:
 * - Rises cleanly through the bottom edge above the floating nav bar
 * - Swipe downward to dismiss immediately with velocity projection; symmetric exit path
 */
export const SwipeToast: React.FC<SwipeToastProps> = ({ toast, onDismiss }) => {
  const reduce = useReducedMotion();

  const node = (
    <AnimatePresence>
      {toast && (
        <motion.div
          key={toast.id}
          initial={reduce ? { opacity: 0 } : { opacity: 0, y: 26, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={
            reduce
              ? { opacity: 0, pointerEvents: 'none' }
              : { opacity: 0, y: 22, scale: 0.96, pointerEvents: 'none' }
          }
          transition={{ duration: 0.22, ease: EASE_OUT }}
          drag={reduce ? false : 'y'}
          dragConstraints={{ top: 0, bottom: 72 }}
          dragElastic={{ top: 0.06, bottom: 0.35 }}
          onDragEnd={(_e, info) => {
            if (info.offset.y > 26 || info.velocity.y > 240) {
              hapticTick();
              onDismiss();
            }
          }}
          style={{
            bottom: 'calc(92px + env(safe-area-inset-bottom, 0px))',
            borderColor:
              toast.tone === 'achievement' ? 'var(--accent)' : 'var(--border)',
            touchAction: 'none'
          }}
          className="glass-panel-strong fixed left-1/2 z-[70] flex w-[min(92vw,356px)] -translate-x-1/2 items-center justify-between gap-2.5 rounded-full border py-2 pl-4 pr-2 shadow-[0_14px_36px_rgba(0,0,0,0.52)]"
        >
          <div className="flex min-w-0 flex-1 items-center gap-2">
            {toast.tone === 'achievement' && (
              <Sparkles className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
            )}
            <span className="truncate text-xs font-medium">
              {toast.message}
              {toast.highlight ? (
                <>
                  {' '}
                  <strong className="font-semibold">{toast.highlight}</strong>
                </>
              ) : null}
            </span>
          </div>

          {toast.actionLabel && toast.onAction && (
            <button
              type="button"
              onClick={() => {
                hapticTick();
                toast.onAction?.();
              }}
              className="pressable inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 font-display text-xs font-bold"
              style={{ background: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{toast.actionLabel}</span>
            </button>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );

  if (typeof document === 'undefined') return node;
  return createPortal(node, document.body);
};
