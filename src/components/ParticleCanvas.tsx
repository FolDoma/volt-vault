import React, { useEffect, useRef } from 'react';
import type { RarityTier } from '../types/drink';

interface ParticleCanvasProps {
  active: boolean;
  mode: 'unlock' | 'levelup';
  accentColor: string;
  rarity?: RarityTier;
  originYRatio?: number;
}

interface Shard {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  aspect: number;
  rotation: number;
  vRot: number;
  color: string;
  alpha: number;
  decay: number;
  gravity: number;
  drag: number;
  kind: 'rect' | 'spark';
}

interface Shockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
  color: string;
  lineWidth: number;
}

/**
 * Pure 2D <canvas> 60/120fps Particle Engine (zero DOM nodes per particle):
 * - Unlock mode: flavor-matched shards + silver/white foil scaled by rarity (Common spark pop,
 *   Rare metallic burst, Epic/Legendary two-wave prismatic foil + shockwave rings).
 * - Level-Up mode: dual bottom-corner gold & theme-accent particle cannons with two volleys.
 * - Automatically respects `prefers-reduced-motion: reduce` and cleans up rAF on unmount.
 */
export const ParticleCanvas: React.FC<ParticleCanvasProps> = ({
  active,
  mode,
  accentColor,
  rarity = 'Common',
  originYRatio = 0.42
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!active) return;
    if (
      typeof window === 'undefined' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = window.innerWidth;
    const height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const shards: Shard[] = [];
    const waves: Shockwave[] = [];
    const timers: number[] = [];

    const spawnUnlockWave = (
      count: number,
      speedMin: number,
      speedMax: number,
      palette: string[],
      addWave: boolean
    ) => {
      const cx = width * 0.5;
      const cy = height * originYRatio;
      if (addWave) {
        waves.push({
          x: cx,
          y: cy,
          radius: 22,
          maxRadius: Math.min(width * 0.48, 210),
          alpha: 0.72,
          color: accentColor,
          lineWidth: 3.2
        });
      }
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
        const speed = speedMin + Math.random() * (speedMax - speedMin);
        const isSpark = i % 3 === 0;
        shards.push({
          x: cx + (Math.random() - 0.5) * 14,
          y: cy + (Math.random() - 0.5) * 14,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 1.4,
          size: isSpark ? 3.5 + Math.random() * 2.5 : 5 + Math.random() * 5,
          aspect: isSpark ? 1 : 0.42 + Math.random() * 0.45,
          rotation: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 0.28,
          color: palette[i % palette.length],
          alpha: 1,
          decay: 0.012 + Math.random() * 0.01,
          gravity: 0.14 + Math.random() * 0.06,
          drag: 0.968,
          kind: isSpark ? 'spark' : 'rect'
        });
      }
    };

    const spawnCornerCannons = (countPerSide: number, palette: string[]) => {
      const origins = [
        { x: width * 0.06, y: height * 0.94, baseAngle: -Math.PI * 0.34 },
        { x: width * 0.94, y: height * 0.94, baseAngle: -Math.PI * 0.66 }
      ];
      for (const o of origins) {
        for (let i = 0; i < countPerSide; i++) {
          const angle = o.baseAngle + (Math.random() - 0.5) * 0.58;
          const speed = 10 + Math.random() * 9.5;
          shards.push({
            x: o.x,
            y: o.y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            size: 5.5 + Math.random() * 5.5,
            aspect: 0.4 + Math.random() * 0.45,
            rotation: Math.random() * Math.PI * 2,
            vRot: (Math.random() - 0.5) * 0.32,
            color: palette[i % palette.length],
            alpha: 1,
            decay: 0.0085 + Math.random() * 0.007,
            gravity: 0.24,
            drag: 0.982,
            kind: i % 4 === 0 ? 'spark' : 'rect'
          });
        }
      }
    };

    if (mode === 'unlock') {
      if (rarity === 'Legendary' || rarity === 'Epic') {
        const prismatic = [accentColor, '#FFFFFF', '#E2E8F0', '#38BDF8', '#F472B6', '#FACC15'];
        spawnUnlockWave(56, 4.5, 11.5, prismatic, true);
        timers.push(
          window.setTimeout(() => {
            spawnUnlockWave(34, 3.2, 8.8, [accentColor, '#FFFFFF', '#FDE047', '#C084FC'], true);
          }, 145)
        );
      } else if (rarity === 'Rare') {
        const metallic = [accentColor, '#FFFFFF', '#E2E8F0', '#CBD5E1'];
        spawnUnlockWave(44, 4.0, 9.8, metallic, true);
      } else {
        const clean = [accentColor, '#FFFFFF', '#E2E8F0'];
        spawnUnlockWave(26, 3.4, 7.6, clean, true);
      }
    } else {
      const goldPalette = ['#FACC15', '#FDE047', '#F59E0B', accentColor, '#FFFFFF'];
      spawnCornerCannons(38, goldPalette);
      timers.push(
        window.setTimeout(() => {
          spawnCornerCannons(28, goldPalette);
        }, 180)
      );
    }

    let rafId = 0;
    let lastTime = performance.now();

    const frame = (now: number) => {
      const dt = Math.min((now - lastTime) / 16.667, 2.2);
      lastTime = now;

      ctx.clearRect(0, 0, width, height);

      // Update & draw shockwave rings
      for (let i = waves.length - 1; i >= 0; i--) {
        const w = waves[i];
        w.radius += (w.maxRadius - w.radius) * 0.16 * dt;
        w.alpha -= 0.032 * dt;
        if (w.alpha <= 0.01) {
          waves.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = Math.max(0, w.alpha);
        ctx.strokeStyle = w.color;
        ctx.lineWidth = w.lineWidth * w.alpha;
        ctx.beginPath();
        ctx.arc(w.x, w.y, w.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Update & draw foil shards / sparks
      for (let i = shards.length - 1; i >= 0; i--) {
        const p = shards[i];
        const dragPow = Math.pow(p.drag, dt);
        p.vx *= dragPow;
        p.vy = p.vy * dragPow + p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rotation += p.vRot * dt;
        p.alpha -= p.decay * dt;

        if (p.alpha <= 0.01 || p.y > height + 40) {
          shards.splice(i, 1);
          continue;
        }

        ctx.save();
        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;
        if (p.kind === 'spark') {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.5, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const rw = p.size;
          const rh = p.size * p.aspect;
          ctx.fillRect(-rw * 0.5, -rh * 0.5, rw, rh);
        }
        ctx.restore();
      }

      if (shards.length > 0 || waves.length > 0) {
        rafId = requestAnimationFrame(frame);
      }
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, [active, mode, accentColor, rarity, originYRatio]);

  if (!active) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[60] h-full w-full"
    />
  );
};
