import React, { Suspense, lazy, useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { App as CapacitorApp } from '@capacitor/app';
import type { ThemeId } from '../types/drink';
import { THEME_TOKENS } from '../utils/themeTokens';

const Aurora = lazy(() => import('./reactbits/Aurora'));
const Waves = lazy(() => import('./reactbits/Waves'));
const Grainient = lazy(() => import('./reactbits/Grainient'));
const Plasma = lazy(() => import('./reactbits/Plasma'));
const Galaxy = lazy(() => import('./reactbits/Galaxy'));
const Threads = lazy(() => import('./reactbits/Threads'));
const DarkVeil = lazy(() => import('./reactbits/DarkVeil'));
const LightRays = lazy(() => import('./reactbits/LightRays'));

interface ThemeBackgroundProps {
  theme: ThemeId;
}

const useAppForeground = (): boolean => {
  const [isActive, setIsActive] = useState<boolean>(() =>
    typeof document === 'undefined' ? true : !document.hidden
  );

  useEffect(() => {
    const onVisibility = () => setIsActive(!document.hidden);
    document.addEventListener('visibilitychange', onVisibility);

    let removeAppState: (() => void) | null = null;
    if (Capacitor.isNativePlatform()) {
      void CapacitorApp.addListener('appStateChange', ({ isActive: nextActive }) => {
        setIsActive(nextActive);
      })
        .then((handle) => {
          removeAppState = () => {
            void handle.remove();
          };
        })
        .catch(() => {});
    }

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      removeAppState?.();
    };
  }, []);

  return isActive;
};

const usePrefersReducedMotion = (): boolean => {
  const [reduced, setReduced] = useState<boolean>(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return reduced;
};

export const ThemeBackground: React.FC<ThemeBackgroundProps> = ({ theme }) => {
  const isActive = useAppForeground();
  const reducedMotion = usePrefersReducedMotion();
  const token = THEME_TOKENS[theme] ?? THEME_TOKENS['og-green'];

  const renderBackground = () => {
    switch (theme) {
      case 'og-green':
        return (
          <Aurora
            key="og-green"
            colorStops={['#123B00', '#95D600', '#0B2400']}
            amplitude={0.85}
            blend={0.55}
            speed={reducedMotion ? 0 : 0.45}
            height={0.5}
            glow={0.55}
            brightness={0.9}
            opacity={0.85}
            mouseInteraction={false}
            intro={false}
            paused={reducedMotion}
          />
        );

      case 'ultra-frost':
        return (
          <Waves
            key="ultra-frost"
            lineColor="#CBD5E1"
            accentColor="#94A3B8"
            backgroundColor="#F4F5F7"
            spacing={14}
            lineWidth={0.9}
            amplitude={24}
            speed={reducedMotion ? 0 : 0.4}
            opacity={0.55}
            lightMode={true}
            mouseInteraction={false}
            clickRipple={false}
            intro={false}
            paused={reducedMotion}
          />
        );

      case 'mango-loco':
        return (
          <Grainient
            key="mango-loco"
            colors={['#060711', '#22D3EE', '#F59E0B', '#060711']}
            speed={reducedMotion ? 0 : 0.45}
            flow={0.7}
            scale={1.1}
            softness={1.1}
            silk={0.4}
            grainAmount={0.05}
            contrast={0.92}
            saturation={0.9}
            interactive={false}
            clickSwirl={false}
            intro={false}
            style={{ opacity: 0.7 }}
          />
        );

      case 'pipeline-pink':
        return (
          <Plasma
            key="pipeline-pink"
            color="#FB7185"
            speed={reducedMotion ? 0 : 0.4}
            direction="forward"
            scale={1.1}
            softness={0.65}
            brightness={0.78}
            quality={0.65}
            opacity={0.42}
            mouseInteractive={false}
            intro={false}
            paused={reducedMotion}
          />
        );

      case 'ultra-violet':
        return (
          <Galaxy
            key="ultra-violet"
            starColors={['#C084FC', '#818CF8', '#E9D5FF']}
            density={0.9}
            speed={reducedMotion ? 0 : 0.45}
            starSpeed={reducedMotion ? 0 : 0.35}
            glowIntensity={0.35}
            saturation={0.65}
            twinkleIntensity={0.35}
            rotationSpeed={reducedMotion ? 0 : 0.05}
            transparent={true}
            mouseInteraction={false}
            mouseRepulsion={false}
            clickWarp={false}
            intro={false}
            disableAnimation={reducedMotion}
            opacity={0.9}
          />
        );

      case 'stealth-cyan':
        return (
          <Threads
            key="stealth-cyan"
            color={[0.706, 0.941, 0.0]}
            amplitude={1.2}
            distance={0.35}
            speed={reducedMotion ? 0 : 0.4}
            lineCount={72}
            brightness={1.15}
            opacity={0.85}
            enableMouseInteraction={false}
            paused={reducedMotion}
          />
        );

      case 'hell-red':
        return (
          <DarkVeil
            key="hell-red"
            color="#E30613"
            speed={reducedMotion ? 0 : 0.35}
            scale={1.05}
            flow={0.85}
            brightness={0.92}
            glow={0.45}
            quality={0.6}
            opacity={0.72}
            mouseInteraction={false}
            intro={false}
            paused={reducedMotion}
          />
        );

      case 'redbull-racing':
        return (
          <LightRays
            key="redbull-racing"
            raysOrigin="top-center"
            raysColor="#60A5FA"
            raysSpeed={reducedMotion ? 0 : 0.65}
            lightSpread={0.85}
            rayLength={2.8}
            rayDensity={1.1}
            glow={1.0}
            haze={0.35}
            intensity={1.5}
            fadeDistance={1.35}
            followMouse={false}
            cursorShadow={false}
            clickPulse={false}
            intro={false}
            opacity={0.95}
          />
        );

      default:
        return null;
    }
  };

  return (
    <div
      aria-hidden="true"
      className="ambient-tint pointer-events-none fixed inset-0 z-0 h-[100dvh] w-[100vw] overflow-hidden"
      style={{ backgroundColor: token.bg }}
    >
      {isActive ? (
        <Suspense fallback={null}>
          <div key={theme} className="relative h-full w-full">
            {renderBackground()}
          </div>
        </Suspense>
      ) : null}

      {theme === 'redbull-racing' && (
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 85% 45% at 50% 100%, rgba(225, 29, 72, 0.22) 0%, transparent 72%)'
          }}
        />
      )}

      {!token.light && (
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'linear-gradient(to bottom, rgba(0, 0, 0, 0.42) 0%, transparent 26%)'
          }}
        />
      )}
    </div>
  );
};
