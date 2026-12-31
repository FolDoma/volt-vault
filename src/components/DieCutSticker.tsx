import React, { useEffect, useRef, useState } from 'react';
import { animate, motion, useMotionValue, useReducedMotion } from 'framer-motion';
import type { DrinkCatalogItem, MasteryTier, RarityTier } from '../types/drink';
import { EASE_OUT } from '../utils/motion';
import { gyroAllowed, requestGyroPermission, subscribeGyro } from '../utils/gyroPermission';

export type StickerFinishKind = 'matte' | 'rare' | 'prismatic';

export function resolveStickerFinish(
  rarity: RarityTier,
  mastery: MasteryTier,
  series: string
): StickerFinishKind {
  if (mastery === 'holo' || mastery === 'gold') return 'prismatic';
  if (mastery === 'chrome') return 'rare';
  if (rarity === 'Legendary' || rarity === 'Epic' || series === 'Ultra') return 'prismatic';
  if (rarity === 'Rare') return 'rare';
  return 'matte';
}

interface DieCutStickerProps {
  drink: DrinkCatalogItem;
  mastery?: MasteryTier;
  locked?: boolean;
  size?: 'sm' | 'md' | 'lg';
  interactive?: boolean;
  /** Enables low-pass damped gyroscope light-band glide on the active centered Flow can */
  gyroActive?: boolean;
  playSweep?: boolean;
}

/**
 * Pure Razor-Sharp Optical Foil Die-Cut Sticker (Zero WebGL):
 * - At rest (`tilt = 0`), the can artwork is 100% crisp, vibrant, and untouched (foil opacity = 0).
 * - Two tightly alpha-masked layers (`mask-image: url(...)`) driven by `--tilt-x`, `--tilt-y`, `--tilt-mag`:
 *   • Layer A (All unlocked cans): narrow diagonal white specular band (`soft-light`) for glossy laminated vinyl.
 *   • Layer B (Rare / Epic / Ultra): tight iridescent band (cyan → violet → gold) + fine micro-grain
 *     (`color-dodge` at controlled low max opacity: 0.28 Rare, 0.45 Epic/Ultra) that flashes only where light hits.
 * - Real phone gyroscope (`deviceorientation` with smooth low-pass damping) on Inspector & active Flow can,
 *   plus 1:1 finger-drag 2.5D tilt with spring return in the Inspector.
 */
export const DieCutSticker: React.FC<DieCutStickerProps> = ({
  drink,
  mastery = 'standard',
  locked = false,
  size = 'lg',
  interactive = true,
  gyroActive = false,
  playSweep = false
}) => {
  const finish = resolveStickerFinish(drink.rarity, mastery, drink.series);
  const reduceMotion = useReducedMotion();
  const stageRef = useRef<HTMLDivElement>(null);
  const foilLayerARef = useRef<HTMLDivElement>(null);
  const foilLayerBRef = useRef<HTMLDivElement>(null);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [drink.imageUrl]);

  // MotionValues for 2.5D tilt in Inspector (zero React re-renders)
  const rotateX = useMotionValue(0);
  const rotateY = useMotionValue(0);
  const scale = useMotionValue(1);
  const draggingRef = useRef(false);

  // Current & target normalized tilt (-1..1) for smooth low-pass gyro damping
  const tiltState = useRef({
    tx: 0,
    ty: 0,
    targetX: 0,
    targetY: 0,
    rafId: 0
  });

  const maxPrismOpacity = locked
    ? 0
    : finish === 'prismatic'
      ? 0.45
      : finish === 'rare'
        ? 0.28
        : 0;

  // Direct DOM write to the two masked foil leaves ONLY (never on a parent with children)
  const applyFoilVars = (tx: number, ty: number) => {
    const mag = Math.min(1, Math.hypot(tx, ty) * 1.45);
    const posX = (50 + tx * 42).toFixed(2);
    const posY = (50 + ty * 42).toFixed(2);

    const layerA = foilLayerARef.current;
    if (layerA) {
      layerA.style.backgroundPosition = `${posX}% ${posY}%`;
      // Locked cans get a restrained monochrome/theme-tinted sheen; unlocked get crisp vinyl glare
      layerA.style.opacity = (mag * (locked ? 0.36 : 0.92)).toFixed(3);
    }

    const layerB = foilLayerBRef.current;
    if (layerB && maxPrismOpacity > 0) {
      const prismPosX = (50 - tx * 46).toFixed(2);
      const prismPosY = (50 - ty * 38).toFixed(2);
      layerB.style.backgroundPosition = `${prismPosX}% ${prismPosY}%, 0% 0%`;
      layerB.style.opacity = (mag * maxPrismOpacity).toFixed(3);
    }
  };

  // Reset to crisp resting state when drink/finish/locked changes
  useEffect(() => {
    tiltState.current.tx = 0;
    tiltState.current.ty = 0;
    tiltState.current.targetX = 0;
    tiltState.current.targetY = 0;
    applyFoilVars(0, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drink.id, finish, locked]);

  // Smooth low-pass damped gyroscope (`deviceorientation`) for Inspector (including locked preview) & active centered Flow can
  const listenGyro =
    !reduceMotion && !imgFailed && ((size === 'lg' && interactive) || (!locked && size === 'md' && gyroActive));

  const [gyroOk, setGyroOk] = useState(() => gyroAllowed());
  useEffect(() => subscribeGyro(() => setGyroOk(gyroAllowed())), []);

  useEffect(() => {
    if (!listenGyro || !gyroOk || typeof window === 'undefined') return;

    let baseBeta: number | null = null;
    let baseGamma: number | null = null;
    let activeLoop = false;

    const tick = () => {
      const s = tiltState.current;
      if (draggingRef.current) {
        activeLoop = false;
        s.rafId = 0;
        return;
      }
      // Low-pass filter (smooth 60/120fps damping, eliminates sensor jitter)
      s.tx += (s.targetX - s.tx) * 0.14;
      s.ty += (s.targetY - s.ty) * 0.14;

      applyFoilVars(s.tx, s.ty);
      if (size === 'lg') {
        rotateY.set(s.tx * 14);
        rotateX.set(-s.ty * 12);
      }

      if (Math.abs(s.targetX - s.tx) > 0.004 || Math.abs(s.targetY - s.ty) > 0.004) {
        s.rafId = requestAnimationFrame(tick);
      } else {
        activeLoop = false;
        s.rafId = 0;
      }
    };

    const onOrientation = (ev: DeviceOrientationEvent) => {
      if (draggingRef.current || ev.beta === null || ev.gamma === null) return;
      if (baseBeta === null) baseBeta = ev.beta;
      if (baseGamma === null) baseGamma = ev.gamma;

      // Gently re-center baseline slowly so natural posture shifts stay neutral
      baseBeta += (ev.beta - baseBeta) * 0.015;
      baseGamma += (ev.gamma - baseGamma) * 0.015;

      const gx = Math.max(-24, Math.min(24, ev.gamma - baseGamma)) / 24;
      const gy = Math.max(-24, Math.min(24, ev.beta - baseBeta)) / 24;

      // Deadzone near neutral so resting can stays 100% crisp
      tiltState.current.targetX = Math.abs(gx) < 0.05 ? 0 : gx;
      tiltState.current.targetY = Math.abs(gy) < 0.05 ? 0 : gy;

      if (!activeLoop) {
        activeLoop = true;
        tiltState.current.rafId = requestAnimationFrame(tick);
      }
    };

    window.addEventListener('deviceorientation', onOrientation, true);
    return () => {
      window.removeEventListener('deviceorientation', onOrientation, true);
      if (tiltState.current.rafId) {
        cancelAnimationFrame(tiltState.current.rafId);
        tiltState.current.rafId = 0;
      }
      applyFoilVars(0, 0);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listenGyro, gyroOk, size, maxPrismOpacity]);

  const updateFromPointer = (clientX: number, clientY: number) => {
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
    const tx = (nx - 0.5) * 2; // -1..1
    const ty = (ny - 0.5) * 2; // -1..1

    tiltState.current.tx = tx;
    tiltState.current.ty = ty;

    if (!reduceMotion) {
      rotateY.set(tx * 16);
      rotateX.set(-ty * 14);
    }
    applyFoilVars(tx, ty);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactive) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    draggingRef.current = true;
    if (!reduceMotion) {
      animate(scale, 1.03, { type: 'spring', bounce: 0, duration: 0.2 });
    }
    updateFromPointer(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactive || !draggingRef.current) return;
    e.stopPropagation();
    updateFromPointer(e.clientX, e.clientY);
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactive || !draggingRef.current) return;
    e.stopPropagation();
    draggingRef.current = false;

    // Independent X & Y springs return cleanly to neutral
    animate(rotateX, 0, { type: 'spring', bounce: 0.16, duration: 0.42 });
    animate(rotateY, 0, { type: 'spring', bounce: 0.16, duration: 0.42 });
    animate(scale, 1, { type: 'spring', bounce: 0, duration: 0.28 });

    // Smoothly return foil light band back to crisp resting state (opacity -> 0)
    const startX = tiltState.current.tx;
    const startY = tiltState.current.ty;
    const startTime = performance.now();
    const duration = 260;

    const settle = (now: number) => {
      if (draggingRef.current) return;
      const p = Math.min(1, (now - startTime) / duration);
      const ease = 1 - Math.pow(1 - p, 3);
      const cx = startX * (1 - ease);
      const cy = startY * (1 - ease);
      tiltState.current.tx = cx;
      tiltState.current.ty = cy;
      applyFoilVars(cx, cy);
      if (p < 1) {
        tiltState.current.rafId = requestAnimationFrame(settle);
      } else {
        tiltState.current.rafId = 0;
      }
    };
    tiltState.current.rafId = requestAnimationFrame(settle);
  };

  // Crisp neutral desaturated silhouette + theme-accented outline for Grid cells (`size === 'sm'`)
  const gridFilter = locked
    ? 'grayscale(1) brightness(0.36) contrast(1.16) drop-shadow(0 0 1px color-mix(in srgb, var(--accent) 58%, transparent)) drop-shadow(0 6px 10px rgba(0,0,0,0.45))'
    : mastery === 'gold'
      ? 'sepia(0.28) saturate(1.75) drop-shadow(0 8px 10px rgba(0,0,0,0.45))'
      : mastery === 'chrome'
        ? 'saturate(0.32) contrast(1.18) drop-shadow(0 8px 10px rgba(0,0,0,0.45))'
        : 'drop-shadow(0 8px 10px rgba(0,0,0,0.45))';

  // Full die-cut vinyl contour for hero md/lg stickers:
  // Locked drinks render as sleek grayed-out desaturated artwork + theme-accented outline (not a black void)
  const contourFilter = locked
    ? 'grayscale(1) brightness(0.42) contrast(1.15) drop-shadow(0 0 1.5px color-mix(in srgb, var(--accent) 72%, transparent)) drop-shadow(0 0 1px color-mix(in srgb, var(--accent) 45%, transparent)) drop-shadow(0 16px 22px rgba(0,0,0,0.52))'
    : mastery === 'gold'
      ? 'sepia(0.28) saturate(1.75) drop-shadow(0 0 1.5px rgba(254,240,138,0.92)) drop-shadow(0 0 10px color-mix(in srgb, var(--accent) 26%, transparent)) drop-shadow(0 18px 24px rgba(0,0,0,0.52))'
      : mastery === 'chrome'
        ? 'saturate(0.32) contrast(1.18) drop-shadow(0 0 1.5px rgba(241,245,249,0.92)) drop-shadow(0 0 10px color-mix(in srgb, var(--accent) 26%, transparent)) drop-shadow(0 18px 24px rgba(0,0,0,0.52))'
        : 'contrast(1.03) saturate(1.04) drop-shadow(0 0 1.5px rgba(255,255,255,0.88)) drop-shadow(0 0 10px color-mix(in srgb, var(--accent) 26%, transparent)) drop-shadow(0 18px 24px rgba(0,0,0,0.52))';

  const maskStyle = {
    WebkitMaskImage: `url(${drink.imageUrl})`,
    maskImage: `url(${drink.imageUrl})`,
    WebkitMaskRepeat: 'no-repeat' as const,
    maskRepeat: 'no-repeat' as const,
    WebkitMaskPosition: 'center' as const,
    maskPosition: 'center' as const,
    WebkitMaskSize: 'contain' as const,
    maskSize: 'contain' as const
  };

  // Shared Optical Foil Layers (strictly masked to PNG silhouette; opacity 0 at rest)
  // Locked large inspector previews get a subtle monochrome/theme-tinted sheen (no rainbow Layer B)
  const renderOpticalFoilLayers = () => {
    if (imgFailed || (locked && size !== 'lg')) return null;
    return (
      <>
        {/* Layer A — Sharp Specular Glare (or subtle theme-tinted sheen when locked) */}
        <div
          ref={foilLayerARef}
          className="pointer-events-none absolute inset-0 z-20 mix-blend-soft-light"
          style={{
            ...maskStyle,
            opacity: 0,
            backgroundImage: locked
              ? 'linear-gradient(118deg, transparent 36%, color-mix(in srgb, var(--accent) 42%, white) 50%, transparent 64%)'
              : 'linear-gradient(118deg, transparent 38%, rgba(255,255,255,0.45) 50%, transparent 62%)',
            backgroundSize: '240% 240%',
            backgroundPosition: '50% 50%'
          }}
        />

        {/* Layer B — Tight Prismatic Foil Band + Fine Micro-Grain (Unlocked Rare / Epic / Ultra only) */}
        {!locked && maxPrismOpacity > 0 && (
          <div
            ref={foilLayerBRef}
            className="pointer-events-none absolute inset-0 z-30 mix-blend-color-dodge"
            style={{
              ...maskStyle,
              opacity: 0,
              backgroundImage:
                'linear-gradient(118deg, transparent 32%, rgba(56,189,248,0.85) 43%, rgba(192,132,252,0.88) 50%, rgba(250,204,21,0.85) 57%, transparent 68%), repeating-linear-gradient(-42deg, rgba(255,255,255,0.16) 0px, transparent 1.5px, transparent 4px)',
              backgroundSize: '250% 250%, 8px 8px',
              backgroundPosition: '50% 50%, 0% 0%'
            }}
          />
        )}
      </>
    );
  };

  // Compact sizes for Vault Flow (`md`) & Grid (`sm`) — 100% crisp at rest, live gyro on centered Flow can
  if (size === 'sm' || size === 'md') {
    const imgClass = size === 'sm' ? 'h-[112px] w-[76px]' : 'h-[224px] w-[144px]';
    return (
      <div className={`relative flex items-center justify-center ${imgClass}`}>
        {imgFailed ? (
          <div
            className="flex h-[88%] w-[62%] items-center justify-center rounded-2xl border text-center font-display text-xs font-bold"
            style={{
              background: locked ? '#111318' : drink.palette.primary,
              borderColor: locked ? 'rgba(255,255,255,0.14)' : drink.palette.accent,
              color: 'var(--text-muted)'
            }}
          >
            {locked ? '?' : drink.series}
          </div>
        ) : (
          <img
            src={drink.imageUrl}
            alt={locked ? 'Locked can sticker' : drink.name}
            loading={size === 'sm' ? 'lazy' : 'eager'}
            decoding="async"
            onError={() => setImgFailed(true)}
            className="relative z-10 h-full w-full object-contain"
            style={{ filter: size === 'sm' ? gridFilter : contourFilter }}
            draggable={false}
          />
        )}
        {size === 'md' && gyroActive && renderOpticalFoilLayers()}
      </div>
    );
  }

  // Large Interactive 2.5D Tilt & Pure Optical Foil Inspector Stage
  return (
    <div
      ref={stageRef}
      data-sheet-no-drag
      style={{ perspective: 950, touchAction: 'none' }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      className="glass-panel relative flex h-[290px] w-full cursor-grab items-center justify-center overflow-hidden rounded-[26px] active:cursor-grabbing select-none"
    >
      {/* Subtle Theme/Flavor Ambient Halo */}
      <div
        className="pointer-events-none absolute h-48 w-48 rounded-full blur-3xl"
        style={{
          background: locked ? 'var(--accent)' : drink.palette.accent,
          opacity: locked ? 0.14 : 0.22
        }}
      />

      {/* Tilting 2.5D Die-Cut Vinyl Sticker */}
      <motion.div
        style={{
          rotateX,
          rotateY,
          scale,
          transformStyle: 'preserve-3d'
        }}
        className="relative flex h-[228px] w-[156px] items-center justify-center"
      >
        {imgFailed ? (
          <div
            className="flex h-[200px] w-[112px] flex-col items-center justify-center rounded-3xl border px-3 text-center"
            style={{
              background: locked ? '#111318' : drink.palette.primary,
              borderColor: locked ? 'rgba(255,255,255,0.16)' : drink.palette.accent
            }}
          >
            <span className="font-display text-lg font-bold" style={{ color: drink.palette.accent }}>
              {locked ? '?' : drink.series}
            </span>
          </div>
        ) : (
          <img
            src={drink.imageUrl}
            alt={locked ? 'Locked can sticker' : drink.name}
            decoding="async"
            onError={() => setImgFailed(true)}
            className="relative z-10 h-full w-full object-contain"
            style={{ filter: contourFilter }}
            draggable={false}
          />
        )}

        {/* Razor-Sharp Masked Optical Foil Layers (Invisible at rest, glides on phone/finger tilt) */}
        {renderOpticalFoilLayers()}

        {/* One-time Unlock Diagonal Glint Sweep */}
        {!imgFailed && !locked && playSweep && (
          <div
            className="pointer-events-none absolute inset-0 z-40 overflow-hidden"
            style={maskStyle}
          >
            <motion.div
              initial={{ x: '-140%', opacity: 0 }}
              animate={{ x: '140%', opacity: [0, 0.92, 0] }}
              transition={{
                delay: 0.06,
                duration: 0.44,
                ease: EASE_OUT
              }}
              className="h-full w-full"
              style={{
                background:
                  'linear-gradient(118deg, transparent 36%, rgba(255,255,255,0.85) 50%, transparent 64%)'
              }}
            />
          </div>
        )}
      </motion.div>

      {/* Tactile Hint Pill */}
      <div
        className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border px-3 py-1 font-mono text-[10px]"
        style={{
          background: 'var(--bg-elevated)',
          borderColor: 'var(--border)',
          color: 'var(--text-muted)'
        }}
      >
        {locked
          ? 'Locked · scan to peel & stick'
          : finish === 'prismatic'
            ? 'Tilt or drag · prismatic foil'
            : finish === 'rare'
              ? 'Tilt or drag · metallic foil'
              : 'Tilt or drag · matte vinyl'}
      </div>
    </div>
  );
};
