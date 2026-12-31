import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Capacitor } from '@capacitor/core';
import { BarcodeScanner } from '@capacitor-mlkit/barcode-scanning';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  CheckCircle2,
  Palette,
  Shield,
  Sparkles
} from 'lucide-react';
import type { UserSettings } from '../types/drink';
import { THEME_OPTIONS } from '../utils/themeOptions';
import { BottomSheet } from './BottomSheet';
import { ScrubField } from './micro/ScrubField';
import { EASE_OUT } from '../utils/motion';
import { hapticMedium, hapticTick } from '../utils/haptics';

export interface OnboardingSheetProps {
  open: boolean;
  settings: UserSettings;
  onUpdateSettings: (patch: Partial<UserSettings>) => void;
  onComplete: () => void;
}

type StepIndex = 0 | 1 | 2;
type CameraPermissionState = 'idle' | 'requesting' | 'granted' | 'denied' | 'web-ready';

const stepVariants = {
  enter: (dir: number) => ({
    opacity: 0,
    x: dir >= 0 ? 18 : -18
  }),
  center: {
    opacity: 1,
    x: 0
  },
  exit: (dir: number) => ({
    opacity: 0,
    x: dir >= 0 ? -18 : 18
  })
};

export const OnboardingSheet: React.FC<OnboardingSheetProps> = ({
  open,
  settings,
  onUpdateSettings,
  onComplete
}) => {
  const prefersReduced = useReducedMotion();
  const [[step, direction], setStepState] = useState<[StepIndex, number]>([0, 1]);
  const [cameraState, setCameraState] = useState<CameraPermissionState>('idle');

  useEffect(() => {
    if (open) {
      setStepState([0, 1]);
      setCameraState('idle');
    }
  }, [open]);

  const maybeTick = () => {
    if (settings.hapticsEnabled !== false) hapticTick();
  };

  const goToStep = (next: StepIndex) => {
    maybeTick();
    setStepState(([prev]) => [next, next >= prev ? 1 : -1]);
  };

  const handleRequestCamera = async () => {
    maybeTick();
    setCameraState('requesting');

    if (Capacitor.isNativePlatform()) {
      try {
        const res = await BarcodeScanner.requestPermissions();
        if (res.camera === 'granted' || res.camera === 'limited') {
          if (settings.hapticsEnabled !== false) hapticMedium();
          setCameraState('granted');
        } else {
          setCameraState('denied');
        }
      } catch {
        setCameraState('denied');
      }
      return;
    }

    // Graceful web fallback: test mediaDevices permission if available, else mark web-ready
    if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        stream.getTracks().forEach((track) => track.stop());
        if (settings.hapticsEnabled !== false) hapticMedium();
        setCameraState('granted');
      } catch {
        setCameraState('web-ready');
      }
    } else {
      setCameraState('web-ready');
    }
  };

  const handleFinish = () => {
    if (settings.hapticsEnabled !== false) hapticMedium();
    onComplete();
  };

  return (
    <BottomSheet
      open={open}
      sheetKey="onboarding-sheet-overlay"
      maxHeightClass="max-h-[90dvh]"
      onClose={handleFinish}
      scrollResetKey={step}
      header={
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5" aria-label={`Step ${step + 1} of 3`}>
            {[0, 1, 2].map((idx) => {
              const active = idx === step;
              const completed = idx < step;
              return (
                <span
                  key={idx}
                  className="h-1.5 rounded-full transition-all duration-200"
                  style={{
                    width: active ? 24 : 8,
                    background: active || completed ? 'var(--accent)' : 'var(--track)'
                  }}
                />
              );
            })}
            <span
              className="tabular-nums ml-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: 'var(--text-muted)' }}
            >
              {step + 1} / 3
            </span>
          </div>

          {step < 2 ? (
            <button
              type="button"
              onClick={handleFinish}
              className="pressable flex min-h-[44px] items-center rounded-full px-3 font-mono text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: 'var(--text-muted)' }}
            >
              Skip
            </button>
          ) : (
            <span className="h-11" aria-hidden="true" />
          )}
        </div>
      }
    >
      <div className="pb-2">
        <AnimatePresence mode="wait" custom={direction} initial={false}>
          {step === 0 && (
            <motion.div
              key="onboarding-step-1"
              custom={direction}
              variants={prefersReduced ? undefined : stepVariants}
              initial={prefersReduced ? { opacity: 0 } : 'enter'}
              animate={prefersReduced ? { opacity: 1 } : 'center'}
              exit={prefersReduced ? { opacity: 0 } : 'exit'}
              transition={{ duration: 0.2, ease: EASE_OUT }}
              className="space-y-4"
            >
              <div>
                <div
                  className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider"
                  style={{ color: 'var(--accent)' }}
                >
                  <Palette className="h-3.5 w-3.5" />
                  <span>Welcome to VoltVault</span>
                </div>
                <h2 className="display-heading mt-1 text-2xl font-bold">
                  Choose your <span style={{ color: 'var(--accent)' }}>finish</span>
                </h2>
                <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                  Tap any palette for an instant live preview. You can switch anytime in Settings.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {THEME_OPTIONS.map((t) => {
                  const active = settings.theme === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        maybeTick();
                        onUpdateSettings({ theme: t.id });
                      }}
                      className="pressable flex min-h-[56px] items-center gap-2.5 rounded-2xl border p-2.5 text-left transition-colors"
                      style={{
                        background: active ? 'var(--glass-strong)' : 'var(--glass)',
                        borderColor: active ? 'var(--accent)' : 'var(--border)'
                      }}
                    >
                      <span
                        className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border"
                        style={{
                          background: t.surface,
                          borderColor: t.light
                            ? 'rgba(15,23,42,0.14)'
                            : 'rgba(255,255,255,0.14)'
                        }}
                      >
                        <span
                          className="h-3 w-3 rounded-full"
                          style={{
                            background: `linear-gradient(135deg, ${t.accent} 0%, ${t.accent2} 100%)`
                          }}
                        />
                      </span>
                      <span className="min-w-0 flex-1 truncate text-xs font-semibold">
                        {t.name}
                      </span>
                      {active && (
                        <span
                          className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full"
                          style={{ background: 'var(--accent)', color: 'var(--on-accent)' }}
                        >
                          <Check className="h-3 w-3" />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => goToStep(1)}
                className="pressable flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full py-3 font-display text-sm font-bold"
                style={{ background: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
              >
                <span>Continue</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </motion.div>
          )}

          {step === 1 && (
            <motion.div
              key="onboarding-step-2"
              custom={direction}
              variants={prefersReduced ? undefined : stepVariants}
              initial={prefersReduced ? { opacity: 0 } : 'enter'}
              animate={prefersReduced ? { opacity: 1 } : 'center'}
              exit={prefersReduced ? { opacity: 0 } : 'exit'}
              transition={{ duration: 0.2, ease: EASE_OUT }}
              className="space-y-4"
            >
              <div>
                <div
                  className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider"
                  style={{ color: 'var(--accent)' }}
                >
                  <Shield className="h-3.5 w-3.5" />
                  <span>Daily Guardrails</span>
                </div>
                <h2 className="display-heading mt-1 text-2xl font-bold">
                  Dial your <span style={{ color: 'var(--accent)' }}>daily targets</span>
                </h2>
                <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                  Drag horizontally or tap − / + to tune your personal caffeine and sugar rings.
                </p>
              </div>

              <div className="glass-panel space-y-5 rounded-3xl p-4">
                <ScrubField
                  label="Daily Caffeine Target"
                  unit="mg"
                  value={settings.dailyCaffeineLimitMg}
                  min={200}
                  max={600}
                  step={20}
                  accentColor="var(--accent)"
                  icon={<Shield className="h-4 w-4" style={{ color: 'var(--accent)' }} />}
                  helperText="EFSA recommends up to 400 mg/day for healthy adults."
                  onChange={(val) => onUpdateSettings({ dailyCaffeineLimitMg: val })}
                />

                <div className="border-t pt-4" style={{ borderColor: 'var(--border)' }}>
                  <ScrubField
                    label="Daily Sugar Target"
                    unit="g"
                    value={settings.dailySugarLimitG ?? 50}
                    min={20}
                    max={120}
                    step={5}
                    accentColor="var(--warn)"
                    helperText="WHO adult reference is 50 g/day of free sugars."
                    onChange={(val) => onUpdateSettings({ dailySugarLimitG: val })}
                  />
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => goToStep(0)}
                  className="pressable glass-panel flex min-h-[48px] items-center justify-center gap-1.5 rounded-full px-5 font-display text-sm font-bold"
                >
                  <ArrowLeft className="h-4 w-4" />
                  <span>Back</span>
                </button>
                <button
                  type="button"
                  onClick={() => goToStep(2)}
                  className="pressable flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-full py-3 font-display text-sm font-bold"
                  style={{ background: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
                >
                  <span>Continue</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </motion.div>
          )}

          {step === 2 && (
            <motion.div
              key="onboarding-step-3"
              custom={direction}
              variants={prefersReduced ? undefined : stepVariants}
              initial={prefersReduced ? { opacity: 0 } : 'enter'}
              animate={prefersReduced ? { opacity: 1 } : 'center'}
              exit={prefersReduced ? { opacity: 0 } : 'exit'}
              transition={{ duration: 0.2, ease: EASE_OUT }}
              className="space-y-4"
            >
              <div>
                <div
                  className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider"
                  style={{ color: 'var(--accent)' }}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Ready to Scan</span>
                </div>
                <h2 className="display-heading mt-1 text-2xl font-bold">
                  Instant <span style={{ color: 'var(--accent)' }}>barcode scanning</span>
                </h2>
                <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                  Grant camera access now so opening the Scan tab locks onto cans immediately. All
                  processing stays 100% offline on your device.
                </p>
              </div>

              <div className="glass-panel space-y-3 rounded-3xl p-4">
                <div className="flex items-center gap-3">
                  <div
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border"
                    style={{
                      borderColor:
                        cameraState === 'granted' ? 'var(--accent)' : 'var(--border)',
                      background: 'var(--glass-strong)'
                    }}
                  >
                    {cameraState === 'granted' ? (
                      <CheckCircle2 className="h-6 w-6" style={{ color: 'var(--accent)' }} />
                    ) : (
                      <Camera className="h-6 w-6" style={{ color: 'var(--accent)' }} />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-display text-sm font-bold">
                      {cameraState === 'granted'
                        ? 'Camera Access Granted'
                        : cameraState === 'web-ready'
                          ? 'Browser Scanner Ready'
                          : cameraState === 'denied'
                            ? 'Camera Permission Not Granted'
                            : 'Camera Permission'}
                    </div>
                    <p className="mt-0.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {cameraState === 'granted'
                        ? 'You are all set for instant EAN-13 & EAN-8 can scanning.'
                        : cameraState === 'web-ready'
                          ? 'Your browser will prompt for camera access when you open Scan, or you can enter barcodes manually.'
                          : cameraState === 'denied'
                            ? 'You can still log cans manually or enable camera access later in device settings.'
                            : 'Used only for scanning can barcodes while the Scan tab is open.'}
                    </p>
                  </div>
                </div>

                {cameraState !== 'granted' && (
                  <button
                    type="button"
                    disabled={cameraState === 'requesting'}
                    onClick={() => void handleRequestCamera()}
                    className="pressable glass-panel-strong flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl py-2.5 font-display text-xs font-bold disabled:opacity-60"
                  >
                    <Camera className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                    <span>
                      {cameraState === 'requesting'
                        ? 'Requesting Access…'
                        : cameraState === 'denied'
                          ? 'Try Camera Permission Again'
                          : 'Allow Camera Access'}
                    </span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => goToStep(1)}
                  className="pressable glass-panel flex min-h-[48px] items-center justify-center gap-1.5 rounded-full px-5 font-display text-sm font-bold"
                >
                  <ArrowLeft className="h-4 w-4" />
                  <span>Back</span>
                </button>
                <button
                  type="button"
                  onClick={handleFinish}
                  className="pressable flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-full py-3 font-display text-sm font-bold"
                  style={{ background: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
                >
                  <span>Enter Vault</span>
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </BottomSheet>
  );
};
