import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Award, Sparkles } from 'lucide-react';
import { EASE_OUT } from '../utils/motion';
import { hapticLevelUp } from '../utils/haptics';
import { playLevelUpChord } from '../utils/soundEngine';
import { useBackHandler } from '../utils/backStack';
import { ParticleCanvas } from './ParticleCanvas';

export interface LevelUpPayload {
  fromLevel: number;
  toLevel: number;
  rankTitle: string;
  accentColor: string;
}

interface LevelUpModalProps {
  payload: LevelUpPayload | null;
  onContinue: () => void;
}

/**
 * Celebratory Level-Up Modal (choreograph + apple-design):
 * - Queued right after an unlock/log crosses an XP level threshold
 * - Level emblem ticks up (Lv N → Lv N+1) with bouncy spring pop
 * - Dual bottom-corner gold & theme-accent particle cannons + subtle rotating radial light burst
 * - Celebratory double-pulse haptic feedback on entry
 */
export const LevelUpModal: React.FC<LevelUpModalProps> = ({ payload, onContinue }) => {
  const prefersReduced = useReducedMotion();
  const [displayedLevel, setDisplayedLevel] = useState<number>(payload?.fromLevel ?? 1);

  useBackHandler(Boolean(payload), onContinue);

  useEffect(() => {
    if (!payload) return;
    setDisplayedLevel(payload.fromLevel);
    hapticLevelUp();
    playLevelUpChord();

    if (prefersReduced) {
      setDisplayedLevel(payload.toLevel);
      return;
    }

    const timer = window.setTimeout(() => {
      setDisplayedLevel(payload.toLevel);
    }, 240);
    return () => window.clearTimeout(timer);
  }, [payload, prefersReduced]);

  const modalNode = (
    <AnimatePresence>
      {payload && (
        <motion.div
          key="level-up-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, pointerEvents: 'none' }}
          transition={{ duration: 0.22, ease: EASE_OUT }}
          onClick={onContinue}
          className="fixed inset-0 z-[65] flex items-center justify-center bg-black/80 p-5 backdrop-blur-md"
        >
          {/* Dual Bottom-Corner Gold & Accent Cannons */}
          <ParticleCanvas
            active={Boolean(payload)}
            mode="levelup"
            accentColor={payload.accentColor}
          />

          <motion.div
            initial={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.92, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95 }}
            transition={{ duration: 0.26, ease: EASE_OUT }}
            onClick={(e) => e.stopPropagation()}
            className="glass-panel-strong relative z-10 w-full max-w-xs overflow-hidden rounded-[34px] border p-6 text-center shadow-[0_24px_70px_rgba(0,0,0,0.65)]"
            style={{ borderColor: 'var(--border)' }}
          >
            {/* Subtle Rotating Radial Light Burst Behind Emblem */}
            <motion.div
              aria-hidden="true"
              animate={prefersReduced ? undefined : { rotate: 360 }}
              transition={
                prefersReduced
                  ? undefined
                  : { duration: 18, repeat: Infinity, ease: 'linear' }
              }
              className="pointer-events-none absolute left-1/2 top-24 h-64 w-64 -translate-x-1/2 -translate-y-1/2 rounded-full opacity-25"
              style={{
                background: `conic-gradient(from 0deg, transparent 0deg, ${payload.accentColor} 28deg, transparent 58deg, #FACC15 118deg, transparent 152deg, ${payload.accentColor} 210deg, transparent 245deg, #FACC15 305deg, transparent 360deg)`,
                filter: 'blur(18px)'
              }}
            />

            {/* Top Pill */}
            <div className="relative z-10 inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-wider"
              style={{
                background: 'var(--glass-strong)',
                borderColor: 'var(--border)',
                color: '#FACC15'
              }}
            >
              <Sparkles className="h-3 w-3" /> Level Up
            </div>

            {/* Ticking Level Emblem */}
            <div className="relative z-10 my-5 flex flex-col items-center">
              <motion.div
                key={displayedLevel}
                initial={prefersReduced ? { opacity: 1 } : { scale: 0.78, opacity: 0.5 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 420, damping: 18 }}
                className="relative flex h-24 w-24 items-center justify-center rounded-full border-2 shadow-xl"
                style={{
                  background: `radial-gradient(circle at 32% 28%, color-mix(in srgb, ${payload.accentColor} 35%, #18181b), #09090b 80%)`,
                  borderColor: '#FACC15'
                }}
              >
                <div className="text-center">
                  <span className="block font-mono text-[10px] font-bold uppercase tracking-widest opacity-75">
                    LV
                  </span>
                  <strong className="tabular-nums display-heading block text-4xl font-extrabold leading-none text-white">
                    {displayedLevel}
                  </strong>
                </div>
              </motion.div>

              <p
                className="tabular-nums mt-3 font-mono text-[11px]"
                style={{ color: 'var(--text-muted)' }}
              >
                Lv {payload.fromLevel} → Lv {payload.toLevel}
              </p>
            </div>

            {/* Rank Title */}
            <div className="relative z-10">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold" style={{ color: payload.accentColor }}>
                <Award className="h-4 w-4" />
                <span>Rank Milestone</span>
              </div>
              <h2 className="display-heading mt-1 text-2xl font-bold">{payload.rankTitle}</h2>
              <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                Keep scanning cans to unlock rare foil finishes and climb the VoltVault ranks.
              </p>
            </div>

            {/* Single Crisp Continue CTA */}
            <button
              type="button"
              onClick={onContinue}
              className="pressable relative z-10 mt-6 flex min-h-[48px] w-full items-center justify-center rounded-full py-3 font-display text-sm font-bold"
              style={{ background: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
            >
              Continue
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  if (typeof document === 'undefined') return modalNode;
  return createPortal(modalNode, document.body);
};
