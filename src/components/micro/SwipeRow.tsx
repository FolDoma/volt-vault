import React, { useState } from 'react';
import { animate, motion, useMotionValue, useTransform } from 'framer-motion';
import { Trash2 } from 'lucide-react';
import { EASE_OUT } from '../../utils/motion';
import { hapticMedium, hapticTick } from '../../utils/haptics';

interface SwipeRowProps {
  onDelete: () => void;
  deleteLabel: string;
  children: (ctx: { swipedOpen: boolean; closeRow: () => void }) => React.ReactNode;
}

/**
 * React Bits–inspired SwipeRow:
 * - Velocity-snapping swipe-left-to-delete with 1:1 finger tracking and Apple momentum projection
 * - Full-swipe commit triggers hapticMedium + smooth collapse; partial swipe locks open to reveal Delete
 */
export const SwipeRow: React.FC<SwipeRowProps> = ({ onDelete, deleteLabel, children }) => {
  const x = useMotionValue(0);
  const actionScale = useTransform(x, [-88, -24, 0], [1, 0.88, 0.82]);
  const revealOpacity = useTransform(x, [-20, -2], [1, 0]);
  const [swipedOpen, setSwipedOpen] = useState(false);

  const closeRow = () => {
    setSwipedOpen(false);
    animate(x, 0, { type: 'spring', bounce: 0, duration: 0.24 });
  };

  return (
    <motion.div
      layout="position"
      initial={{ opacity: 1, height: 'auto' }}
      exit={{ opacity: 0, height: 0, scale: 0.96 }}
      transition={{ duration: 0.2, ease: EASE_OUT }}
      className="overflow-hidden"
    >
      <div className="relative mb-2 overflow-hidden rounded-2xl">
        {/* Revealed Red Delete Action Behind Row (100% hidden at x=0 so it never bleeds through) */}
        <motion.div
          style={{ background: 'var(--danger)', opacity: revealOpacity }}
          className="absolute inset-y-0 right-0 flex w-24 items-center justify-end pr-1.5"
        >
          <motion.button
            type="button"
            style={{ scale: actionScale }}
            aria-label={deleteLabel}
            onClick={() => {
              hapticMedium();
              onDelete();
            }}
            className="pressable flex h-full min-w-[76px] flex-col items-center justify-center gap-0.5 text-white"
          >
            <Trash2 className="h-4 w-4" />
            <span className="text-[10px] font-bold">Delete</span>
          </motion.button>
        </motion.div>

        {/* Foreground Opaque Velocity-Snapping Swipe Surface */}
        <motion.div
          drag="x"
          dragDirectionLock
          dragConstraints={{ left: -92, right: 0 }}
          dragElastic={{ left: 0.16, right: 0.04 }}
          dragMomentum={false}
          style={{
            x,
            touchAction: 'pan-y',
            background: 'var(--surface-solid)',
            borderColor: 'var(--border)'
          }}
          onDragEnd={(_e, info) => {
            const projected = info.offset.x + info.velocity.x * 0.14;
            if (projected < -155 || info.velocity.x < -520) {
              hapticMedium();
              onDelete();
              return;
            }
            if (projected < -44 || info.velocity.x < -200) {
              if (!swipedOpen) hapticTick();
              setSwipedOpen(true);
              animate(x, -86, { type: 'spring', bounce: 0.12, duration: 0.28, velocity: info.velocity.x });
            } else {
              setSwipedOpen(false);
              animate(x, 0, { type: 'spring', bounce: 0, duration: 0.26, velocity: info.velocity.x });
            }
          }}
          className="relative z-10 flex min-h-[56px] w-full items-center gap-2 rounded-2xl border py-2 pl-3.5 pr-1.5"
        >
          {children({ swipedOpen, closeRow })}

          {/* Discoverable 44x44 Trailing Delete Button */}
          <button
            type="button"
            aria-label={deleteLabel}
            onClick={(e) => {
              e.stopPropagation();
              hapticMedium();
              onDelete();
            }}
            className="pressable flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-colors"
            style={{ color: 'var(--text-muted)' }}
          >
            <Trash2 className="h-4 w-4 opacity-70" />
          </button>
        </motion.div>
      </div>
    </motion.div>
  );
};
