import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import {
  Camera,
  CheckCircle2,
  Flashlight,
  FlashlightOff,
  Keyboard,
  Link2,
  RefreshCw,
  Settings,
  Sparkles,
  X
} from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { BarcodeFormat, BarcodeScanner, LensFacing } from '@capacitor-mlkit/barcode-scanning';
import { Html5Qrcode } from 'html5-qrcode';
import type { ConsumptionLog, DrinkCatalogItem } from '../types/drink';
import { findDrinkByBarcode, linkBarcodeToDrink, normalizeBarcode } from '../db/vaultDb';
import { getBrandMeta } from '../data/brands';
import { DieCutSticker } from '../components/DieCutSticker';
import { LinkBarcodeSheet } from '../components/LinkBarcodeSheet';
import { ParticleCanvas } from '../components/ParticleCanvas';
import { RarityBadge } from '../components/RarityBadge';
import { EASE_OUT } from '../utils/motion';
import { hapticHeavy, hapticTick } from '../utils/haptics';
import { playCanPopUnlock } from '../utils/soundEngine';
import { useBackHandler } from '../utils/backStack';

export interface LogDrinkOutcome {
  log: ConsumptionLog;
  xpBefore: number;
  xpAfter: number;
  xpForNextLevel: number;
  levelBefore: number;
  levelAfter: number;
  wasHuntComplete?: boolean;
}

interface ScannerScreenProps {
  catalog: DrinkCatalogItem[];
  isLight: boolean;
  onLogDrink: (drink: DrinkCatalogItem, barcode?: string) => Promise<LogDrinkOutcome>;
  onReassignScan?: (
    logId: number | undefined,
    barcode: string,
    newDrink: DrinkCatalogItem
  ) => Promise<LogDrinkOutcome>;
  onOpenDetail: (drinkId: string) => void;
  onRevealClosed?: () => void;
}

type FocusState = 'idle' | 'scanning' | 'locked';
type RevealBeat = 'charge' | 'burst' | 'settle';

const SUPPORTED_BARCODE_FORMATS: BarcodeFormat[] = [
  BarcodeFormat.Ean13,
  BarcodeFormat.Ean8
];

function setScannerBodyClass(active: boolean) {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.toggle('barcode-scanner-active', active);
  document.body.classList.toggle('barcode-scanner-active', active);
}

export const ScannerScreen: React.FC<ScannerScreenProps> = ({
  catalog,
  isLight,
  onLogDrink,
  onReassignScan,
  onOpenDetail,
  onRevealClosed
}) => {
  const prefersReduced = useReducedMotion();
  const isNative = Capacitor.isNativePlatform();

  const [nativeActive, setNativeActive] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [showManualSheet, setShowManualSheet] = useState(false);

  const [scanningWeb, setScanningWeb] = useState(false);
  const [focusState, setFocusState] = useState<FocusState>('idle');
  const [manualCode, setManualCode] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [linkSheet, setLinkSheet] = useState<{
    barcode: string;
    mode: 'unrecognized' | 'reassign';
    logId?: number;
    currentDrinkName?: string;
  } | null>(null);
  const [reveal, setReveal] = useState<{
    drink: DrinkCatalogItem;
    outcome: LogDrinkOutcome;
    scannedBarcode?: string;
  } | null>(null);
  const [revealBeat, setRevealBeat] = useState<RevealBeat>('settle');
  const [revealSkipped, setRevealSkipped] = useState(false);
  const beatTimersRef = useRef<number[]>([]);

  const webScannerRef = useRef<Html5Qrcode | null>(null);
  const nativeRunningRef = useRef(false);
  const processingLockRef = useRef(false);
  const mountedRef = useRef(true);
  const sessionIdRef = useRef(0);

  const stopWebScanner = useCallback(async () => {
    if (webScannerRef.current) {
      try {
        await webScannerRef.current.stop();
        webScannerRef.current.clear();
      } catch {
        // ignore cleanup errors
      }
      webScannerRef.current = null;
    }
    if (mountedRef.current) {
      setScanningWeb(false);
      setFocusState('idle');
    }
  }, []);

  const stopNativeScanner = useCallback(async () => {
    // Invalidate any in-flight startNativeScanner() promise and restore opaque background synchronously
    sessionIdRef.current += 1;
    setScannerBodyClass(false);
    if (mountedRef.current) {
      setNativeActive(false);
      setTorchOn(false);
    }
    if (!isNative) return;

    const wasRunning = nativeRunningRef.current;
    nativeRunningRef.current = false;
    try {
      await BarcodeScanner.removeAllListeners();
    } catch {
      // ignore listener cleanup errors
    }
    if (wasRunning) {
      try {
        await BarcodeScanner.stopScan();
      } catch {
        // ignore if already stopped
      }
    }
  }, [isNative]);

  const clearBeatTimers = useCallback(() => {
    beatTimersRef.current.forEach((t) => window.clearTimeout(t));
    beatTimersRef.current = [];
  }, []);

  const triggerReveal = useCallback(
    (drink: DrinkCatalogItem, outcome: LogDrinkOutcome, scannedBarcode?: string) => {
      clearBeatTimers();
      setReveal({ drink, outcome, scannedBarcode });

      if (prefersReduced) {
        setRevealSkipped(true);
        setRevealBeat('settle');
        hapticHeavy();
        playCanPopUnlock();
        return;
      }

      // Beat 1: Charge (~250ms) — dark matte silhouette + tightening glow ring + light haptic tick
      setRevealSkipped(false);
      setRevealBeat('charge');
      hapticTick();

      // Beat 2: Pop & Burst (250ms) — heavy haptic impact + can-pop sound + bright flash + sticker pop + particles
      const t1 = window.setTimeout(() => {
        setRevealBeat('burst');
        hapticHeavy();
        playCanPopUnlock();
      }, 250);

      // Beat 3: Reward Settle (460ms) — rarity pill + +XP pill + XP bar fill
      const t2 = window.setTimeout(() => {
        setRevealBeat('settle');
      }, 460);

      beatTimersRef.current = [t1, t2];
    },
    [clearBeatTimers, prefersReduced]
  );

  const skipRevealToSettle = useCallback(() => {
    if (revealBeat === 'settle') return;
    const wasCharging = revealBeat === 'charge';
    clearBeatTimers();
    setRevealSkipped(true);
    setRevealBeat('settle');
    hapticHeavy();
    if (wasCharging) {
      playCanPopUnlock();
    }
  }, [revealBeat, clearBeatTimers]);

  const handleBarcodeDetected = useCallback(
    async (rawCode: string) => {
      const code = normalizeBarcode(rawCode);
      if (!code || processingLockRef.current) return;
      processingLockRef.current = true;

      // Brief tactile focus-lock contraction on the corner brackets before reveal
      setFocusState('locked');
      hapticTick();

      await Promise.all([stopNativeScanner(), stopWebScanner()]);
      if (!mountedRef.current) return;

      setStatusMsg(null);
      setLinkSheet(null);

      try {
        const found = await findDrinkByBarcode(code);
        if (found) {
          const outcome = await onLogDrink(found, code);
          if (mountedRef.current) {
            triggerReveal(found, outcome, code);
          }
          return;
        }

        if (mountedRef.current) {
          // Open fast 2-tap searchable "Link Barcode to Drink" sheet immediately
          setLinkSheet({ barcode: code, mode: 'unrecognized' });
          setFocusState('idle');
        }
      } finally {
        processingLockRef.current = false;
      }
    },
    [onLogDrink, stopNativeScanner, stopWebScanner, triggerReveal]
  );

  const startNativeScanner = useCallback(async () => {
    if (!isNative || nativeRunningRef.current || !mountedRef.current) return;
    const mySession = ++sessionIdRef.current;
    setStatusMsg(null);
    setLinkSheet(null);
    setPermissionDenied(false);
    processingLockRef.current = false;

    const isStale = () => !mountedRef.current || sessionIdRef.current !== mySession || document.hidden;

    try {
      const perm = await BarcodeScanner.requestPermissions();
      if (isStale()) {
        setScannerBodyClass(false);
        return;
      }

      if (perm.camera !== 'granted' && perm.camera !== 'limited') {
        setPermissionDenied(true);
        setFocusState('idle');
        return;
      }

      await BarcodeScanner.removeAllListeners();
      if (isStale()) {
        setScannerBodyClass(false);
        return;
      }

      await BarcodeScanner.addListener('barcodeScanned', (result) => {
        if (isStale()) return;
        const value = result.barcode?.rawValue?.trim();
        if (!value || processingLockRef.current) return;
        void handleBarcodeDetected(value);
      });

      await BarcodeScanner.addListener('scanError', (ev) => {
        if (!isStale()) {
          setStatusMsg(ev.message || 'Camera scanner encountered an error.');
        }
      });

      if (isStale()) {
        await BarcodeScanner.removeAllListeners().catch(() => {});
        setScannerBodyClass(false);
        return;
      }

      // Mark running & start native CameraX stream before revealing transparent WebView
      nativeRunningRef.current = true;
      await BarcodeScanner.startScan({
        formats: SUPPORTED_BARCODE_FORMATS,
        lensFacing: LensFacing.Back
      });

      // Race-condition guard: if user switched tabs or backgrounded while startScan() was resolving, stop immediately!
      if (isStale()) {
        nativeRunningRef.current = false;
        setScannerBodyClass(false);
        await BarcodeScanner.removeAllListeners().catch(() => {});
        await BarcodeScanner.stopScan().catch(() => {});
        return;
      }

      setScannerBodyClass(true);
      setNativeActive(true);
      setFocusState('scanning');
    } catch (err) {
      await stopNativeScanner();
      if (mountedRef.current && sessionIdRef.current === mySession) {
        setFocusState('idle');
        setStatusMsg(err instanceof Error ? err.message : 'Unable to start native camera.');
      }
    }
  }, [isNative, handleBarcodeDetected, stopNativeScanner]);

  const handleToggleTorch = async () => {
    if (!isNative || !nativeActive) return;
    try {
      hapticTick();
      await BarcodeScanner.toggleTorch();
      setTorchOn((v) => !v);
    } catch {
      // Torch unavailable on some devices
    }
  };

  const startWebScanner = async () => {
    setStatusMsg(null);
    setLinkSheet(null);
    try {
      setScanningWeb(true);
      setFocusState('scanning');
      await new Promise((r) => setTimeout(r, 80));
      const qr = new Html5Qrcode('volt-web-scanner');
      webScannerRef.current = qr;
      await qr.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 220, height: 120 } },
        (decodedText) => {
          void handleBarcodeDetected(decodedText);
        },
        () => {
          // frame without barcode
        }
      );
    } catch {
      setScanningWeb(false);
      setFocusState('idle');
      setStatusMsg('Camera unavailable in this browser. Enter an EAN-13 code or run a test scan below.');
    }
  };

  // Auto-start embedded native camera when Scan tab mounts, and ALWAYS clean up on leave/background/back
  useEffect(() => {
    mountedRef.current = true;
    if (isNative) {
      void startNativeScanner();
    }

    const onVisibilityChange = () => {
      if (document.hidden) {
        void stopNativeScanner();
      } else if (isNative && mountedRef.current && !reveal && !linkSheet) {
        void startNativeScanner();
      }
    };

    const onBackButton = () => {
      void stopNativeScanner();
    };

    const onPageHide = () => {
      void stopNativeScanner();
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    document.addEventListener('backbutton', onBackButton);
    window.addEventListener('pagehide', onPageHide);

    return () => {
      mountedRef.current = false;
      clearBeatTimers();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      document.removeEventListener('backbutton', onBackButton);
      window.removeEventListener('pagehide', onPageHide);
      void stopNativeScanner();
      void stopWebScanner();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isNative]);

  const handleBindDrink = async (target: DrinkCatalogItem) => {
    if (!linkSheet) return;
    const { barcode, mode, logId } = linkSheet;
    setLinkSheet(null);
    setStatusMsg(null);

    if (mode === 'reassign' && onReassignScan) {
      const outcome = await onReassignScan(logId, barcode, target);
      triggerReveal(target, outcome, barcode);
      return;
    }

    await linkBarcodeToDrink(barcode, target.id);
    const outcome = await onLogDrink(target, barcode);
    triggerReveal(target, outcome, barcode);
  };

  const handleDemoScan = async () => {
    const withBarcode = catalog.filter((d) => d.barcodes.length > 0);
    const pool = withBarcode.length ? withBarcode : catalog;
    const sample = pool[Math.floor(Math.random() * pool.length)];
    await handleBarcodeDetected(sample.barcodes[0] ?? '5999999999999');
  };

  const handleCloseReveal = useCallback(() => {
    clearBeatTimers();
    setReveal(null);
    setFocusState('idle');
    onRevealClosed?.();
    if (isNative) {
      void startNativeScanner();
    }
  }, [clearBeatTimers, onRevealClosed, isNative, startNativeScanner]);

  useBackHandler(Boolean(reveal), handleCloseReveal);
  useBackHandler(showManualSheet, () => setShowManualSheet(false));

  const bracketScale = focusState === 'locked' ? 0.93 : focusState === 'scanning' ? 1.02 : 1;
  const bracketColor = focusState === 'locked' ? 'var(--accent)' : 'rgba(255,255,255,0.88)';
  const skipMotion = Boolean(prefersReduced || revealSkipped);

  // NATIVE LIVE EMBEDDED CAMERA HUD (renders cleanly over transparent WebView)
  if (isNative && nativeActive) {
    return (
      <div className="relative flex min-h-[calc(100dvh-132px)] flex-col justify-between">
        {/* Top Floating Frosted Controls */}
        <header className="flex items-center justify-between gap-2">
          <div className="glass-panel-strong rounded-full px-3.5 py-2">
            <span className="display-heading text-sm font-bold text-white">Scan</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label={torchOn ? 'Turn off flashlight' : 'Turn on flashlight'}
              aria-pressed={torchOn}
              onClick={() => void handleToggleTorch()}
              className="pressable glass-panel-strong flex h-11 w-11 items-center justify-center rounded-full"
              style={
                torchOn
                  ? { background: 'var(--cta-bg)', color: 'var(--cta-fg)' }
                  : { color: '#ffffff' }
              }
            >
              {torchOn ? <Flashlight className="h-4 w-4" /> : <FlashlightOff className="h-4 w-4" />}
            </button>

            <button
              type="button"
              aria-label="Manual EAN entry"
              onClick={() => {
                hapticTick();
                setShowManualSheet((v) => !v);
              }}
              className="pressable glass-panel-strong flex h-11 w-11 items-center justify-center rounded-full text-white"
            >
              <Keyboard className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Center Minimal 4-Corner Reticle */}
        <div className="pointer-events-none flex flex-1 flex-col items-center justify-center gap-6">
          <motion.div
            animate={{ scale: bracketScale }}
            transition={{ duration: 0.16, ease: EASE_OUT }}
            className="relative h-40 w-64"
          >
            <span
              className="absolute left-0 top-0 h-6 w-6 rounded-tl-2xl border-l-2 border-t-2 transition-colors duration-150"
              style={{ borderColor: bracketColor }}
            />
            <span
              className="absolute right-0 top-0 h-6 w-6 rounded-tr-2xl border-r-2 border-t-2 transition-colors duration-150"
              style={{ borderColor: bracketColor }}
            />
            <span
              className="absolute bottom-0 left-0 h-6 w-6 rounded-bl-2xl border-b-2 border-l-2 transition-colors duration-150"
              style={{ borderColor: bracketColor }}
            />
            <span
              className="absolute bottom-0 right-0 h-6 w-6 rounded-br-2xl border-b-2 border-r-2 transition-colors duration-150"
              style={{ borderColor: bracketColor }}
            />
          </motion.div>

          {/* Subtle Frosted Status Pill */}
          <div className="glass-panel-strong rounded-full px-4 py-1.5 text-xs font-medium text-white">
            {focusState === 'locked' ? 'Barcode recognized' : 'Align energy drink barcode inside frame'}
          </div>
        </div>

        {/* Optional Compact Manual EAN Tray */}
        <AnimatePresence>
          {showManualSheet && (
            <motion.form
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10 }}
              transition={{ duration: 0.18, ease: EASE_OUT }}
              onSubmit={(e) => {
                e.preventDefault();
                setShowManualSheet(false);
                void handleBarcodeDetected(manualCode);
                setManualCode('');
              }}
              className="glass-panel-strong mb-2 flex items-center gap-2 rounded-2xl p-2"
            >
              <input
                type="text"
                inputMode="numeric"
                autoCapitalize="none"
                autoCorrect="off"
                enterKeyHint="done"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="Enter EAN-13 code"
                className="w-full bg-transparent px-2 font-mono text-base text-white outline-none placeholder:text-white/50"
              />
              <button
                type="submit"
                className="pressable min-h-[40px] shrink-0 rounded-xl px-3.5 py-2 font-display text-xs font-bold"
                style={{ background: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
              >
                Lookup
              </button>
            </motion.form>
          )}
        </AnimatePresence>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <header className="flex items-end justify-between">
        <div>
          <h1 className="display-heading text-[28px] font-bold">Scan</h1>
          <p className="mt-0.5 text-xs" style={{ color: 'var(--text-muted)' }}>
            Point at any Monster, HELL, or Red Bull barcode
          </p>
        </div>
      </header>

      {/* Camera Permission Denied Fallback */}
      {permissionDenied ? (
        <div className="glass-panel space-y-3 rounded-[28px] p-5 text-center">
          <Camera className="mx-auto h-7 w-7 opacity-75" style={{ color: 'var(--accent)' }} />
          <div>
            <h2 className="display-heading text-base font-bold">Camera access needed</h2>
            <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
              Enable camera permission in Android settings to scan energy drink barcodes live, or enter an EAN-13 code below.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => void BarcodeScanner.openSettings()}
              className="pressable flex min-h-[46px] items-center justify-center gap-1.5 rounded-full py-2.5 font-display text-xs font-bold"
              style={{ background: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
            >
              <Settings className="h-4 w-4" /> Open settings
            </button>
            <button
              type="button"
              onClick={() => void startNativeScanner()}
              className="pressable glass-panel-strong flex min-h-[46px] items-center justify-center gap-1.5 rounded-full py-2.5 font-display text-xs font-semibold"
            >
              <RefreshCw className="h-4 w-4" /> Try again
            </button>
          </div>
        </div>
      ) : (
        /* Web Fallback / Idle Viewfinder */
        <div className="glass-panel relative flex h-64 flex-col items-center justify-center overflow-hidden rounded-[28px] bg-black/50">
          {scanningWeb ? (
            <div className="relative h-full w-full">
              <div id="volt-web-scanner" className="h-full w-full" />
              <button
                type="button"
                onClick={() => void stopWebScanner()}
                aria-label="Stop camera"
                className="pressable absolute right-3 top-3 z-20 flex h-11 w-11 items-center justify-center rounded-full bg-black/65 text-white backdrop-blur-md"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ) : null}

          {/* Minimal 4-Corner Reticle */}
          <motion.div
            animate={{ scale: bracketScale }}
            transition={{ duration: 0.16, ease: EASE_OUT }}
            className="pointer-events-none absolute h-32 w-52"
          >
            <span
              className="absolute left-0 top-0 h-5 w-5 rounded-tl-xl border-l-2 border-t-2 transition-colors duration-150"
              style={{ borderColor: bracketColor }}
            />
            <span
              className="absolute right-0 top-0 h-5 w-5 rounded-tr-xl border-r-2 border-t-2 transition-colors duration-150"
              style={{ borderColor: bracketColor }}
            />
            <span
              className="absolute bottom-0 left-0 h-5 w-5 rounded-bl-xl border-b-2 border-l-2 transition-colors duration-150"
              style={{ borderColor: bracketColor }}
            />
            <span
              className="absolute bottom-0 right-0 h-5 w-5 rounded-br-xl border-b-2 border-r-2 transition-colors duration-150"
              style={{ borderColor: bracketColor }}
            />
          </motion.div>

          <div
            className="glass-panel-strong pointer-events-none absolute bottom-4 rounded-full px-3.5 py-1.5 text-[11px] font-medium"
            style={{ color: 'var(--text)' }}
          >
            {focusState === 'locked'
              ? 'Barcode recognized'
              : focusState === 'scanning'
                ? 'Focusing on barcode…'
                : 'Ready to scan'}
          </div>
        </div>
      )}

      {/* Primary Actions (44px+ hit targets) */}
      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => void (isNative ? startNativeScanner() : startWebScanner())}
          className="pressable flex min-h-[48px] items-center justify-center gap-2 rounded-full py-3 font-display text-xs font-bold"
          style={{ background: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
        >
          <Camera className="h-4 w-4" /> Open camera
        </button>
        <button
          type="button"
          onClick={() => void handleDemoScan()}
          className="pressable glass-panel-strong flex min-h-[48px] items-center justify-center gap-2 rounded-full py-3 font-display text-xs font-semibold"
        >
          <Sparkles className="h-4 w-4" style={{ color: 'var(--accent)' }} /> Test unlock
        </button>
      </div>

      {/* Manual EAN-13 Entry */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleBarcodeDetected(manualCode);
          setManualCode('');
        }}
        className="glass-panel flex items-center gap-2 rounded-2xl p-2"
      >
        <Keyboard className="ml-2 h-4 w-4 shrink-0" style={{ color: 'var(--text-muted)' }} />
        <input
          type="text"
          inputMode="numeric"
          autoCapitalize="none"
          autoCorrect="off"
          enterKeyHint="done"
          value={manualCode}
          onChange={(e) => setManualCode(e.target.value)}
          placeholder="Enter EAN-13 (e.g. 5060947546493)"
          className="w-full bg-transparent font-mono text-base sm:text-xs outline-none"
          style={{ color: 'var(--text)' }}
        />
        <button
          type="submit"
          className="pressable min-h-[40px] rounded-xl px-3.5 py-2 font-display text-xs font-bold"
          style={{ background: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
        >
          Lookup
        </button>
      </form>

      {statusMsg && (
        <div className="glass-panel rounded-2xl p-3 text-xs" style={{ color: 'var(--warn)' }}>
          {statusMsg}
        </div>
      )}

      {/* Fast 2-Tap Searchable "Link Barcode to Drink" / "Wrong Flavor?" Sheet */}
      <LinkBarcodeSheet
        open={Boolean(linkSheet)}
        barcode={linkSheet?.barcode ?? null}
        mode={linkSheet?.mode ?? 'unrecognized'}
        currentDrinkName={linkSheet?.currentDrinkName}
        catalog={catalog}
        onClose={() => {
          setLinkSheet(null);
          if (isNative) void startNativeScanner();
        }}
        onSelectDrink={(drink) => void handleBindDrink(drink)}
      />

      {/* 3-Beat Choreographed New-Drink Unlock Sequence (Portaled above navbar, tappable to skip) */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {reveal && (
              <motion.div
                key="unlock-scrim"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0, pointerEvents: 'none' }}
                transition={{ duration: 0.2, ease: EASE_OUT }}
                onClick={() => {
                  if (revealBeat !== 'settle') skipRevealToSettle();
                  else handleCloseReveal();
                }}
                className="fixed inset-0 z-[65] flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
              >
            {/* Beat 2: 60/120fps 2D Canvas Particle Burst + Shockwave Ring */}
            <ParticleCanvas
              active={revealBeat === 'burst' || revealBeat === 'settle'}
              mode="unlock"
              accentColor={reveal.drink.palette.accent}
              rarity={reveal.drink.rarity}
              originYRatio={0.44}
            />

            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.2, ease: EASE_OUT }}
              onClick={(e) => {
                e.stopPropagation();
                if (revealBeat !== 'settle') skipRevealToSettle();
              }}
              className="glass-panel-strong relative z-10 w-full max-w-sm overflow-hidden rounded-[32px] p-5 text-center"
              style={{ borderColor: 'var(--border)' }}
            >
              {/* Beat 2: Quick Bright Flash on Pop */}
              <AnimatePresence>
                {revealBeat === 'burst' && !skipMotion && (
                  <motion.div
                    key="reveal-flash"
                    initial={{ opacity: 0.55 }}
                    animate={{ opacity: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.22, ease: EASE_OUT }}
                    className="pointer-events-none absolute inset-0 z-40 bg-white"
                  />
                )}
              </AnimatePresence>

              {/* Beat 1: Tightening Charge Glow Ring → Beat 2/3: Ambient Flavor Halo */}
              <motion.div
                initial={{ opacity: 0.18, scale: 1.35 }}
                animate={
                  revealBeat === 'charge'
                    ? { opacity: 0.55, scale: 0.82 }
                    : { opacity: 0.28, scale: 1.05 }
                }
                transition={{ duration: skipMotion ? 0.08 : 0.25, ease: EASE_OUT }}
                className="pointer-events-none absolute left-1/2 top-32 h-52 w-52 -translate-x-1/2 rounded-full blur-3xl"
                style={{ background: reveal.drink.palette.accent }}
              />

              {/* Beat 3: Rarity Pill ("NEW • EPIC") + Optional "HUNT COMPLETE" + Floating +XP Pill */}
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={revealBeat === 'settle' ? { opacity: 1, y: 0 } : { opacity: 0, y: -6 }}
                transition={{ duration: skipMotion ? 0.08 : 0.22, ease: EASE_OUT }}
                className="relative z-10 mb-3 flex flex-wrap items-center justify-center gap-1.5"
              >
                {reveal.outcome.wasHuntComplete && (
                  <span
                    className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider"
                    style={{ background: 'var(--warn)', color: '#09090b' }}
                  >
                    HUNT COMPLETE
                  </span>
                )}
                <span
                  className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-display text-[11px] font-bold uppercase tracking-wide"
                  style={{ background: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {reveal.outcome.log.wasFirstUnlock ? 'NEW' : 'LOGGED'} · {reveal.drink.rarity}
                </span>
                <motion.span
                  initial={{ opacity: 0, y: 6, scale: 0.9 }}
                  animate={
                    revealBeat === 'settle'
                      ? { opacity: 1, y: 0, scale: 1 }
                      : { opacity: 0, y: 6, scale: 0.9 }
                  }
                  transition={{ duration: skipMotion ? 0.08 : 0.26, ease: EASE_OUT }}
                  className="tabular-nums rounded-full border px-2.5 py-1 font-mono text-[11px] font-bold"
                  style={{
                    background: 'var(--glass-strong)',
                    borderColor: reveal.drink.palette.accent,
                    color: reveal.drink.palette.accent
                  }}
                >
                  +{reveal.outcome.log.xpAwarded} XP
                </motion.span>
              </motion.div>

              {/* Beat 1 (Dark Matte Silhouette Charging) → Beat 2 (Bouncy Spring Pop into Full-Color Sticker + Diagonal Glint) */}
              <motion.div
                key={revealBeat === 'charge' ? 'charge-can' : 'revealed-can'}
                initial={
                  skipMotion
                    ? { opacity: 1, scale: 1 }
                    : revealBeat === 'charge'
                      ? { opacity: 0.9, scale: 0.94 }
                      : { opacity: 1, scale: 0.84, rotate: -5 }
                }
                animate={
                  revealBeat === 'charge'
                    ? { opacity: 1, scale: 1.04 }
                    : { opacity: 1, scale: 1, rotate: 0 }
                }
                transition={
                  skipMotion
                    ? { duration: 0.08 }
                    : revealBeat === 'charge'
                      ? { duration: 0.24, ease: EASE_OUT }
                      : { type: 'spring', stiffness: 440, damping: 18, mass: 0.85 }
                }
                className="relative z-10"
              >
                <DieCutSticker
                  drink={reveal.drink}
                  mastery="standard"
                  locked={revealBeat === 'charge'}
                  size="lg"
                  interactive={false}
                  playSweep={revealBeat !== 'charge' && !skipMotion}
                />
              </motion.div>

              {/* Beat 3: Drink Title, Macros, Animated XP Progress Bar & CTAs */}
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={revealBeat === 'settle' ? { opacity: 1, y: 0 } : { opacity: 0, y: 8 }}
                transition={{ duration: skipMotion ? 0.08 : 0.24, ease: EASE_OUT }}
                className="relative z-10"
              >
                <div className="mt-3 flex items-center justify-center gap-2">
                  <RarityBadge rarity={reveal.drink.rarity} light={isLight} />
                  <span className="font-mono text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    {getBrandMeta(reveal.drink.brand).shortName} · {reveal.drink.series}
                  </span>
                </div>
                <h3 className="display-heading mt-1.5 text-xl font-bold">{reveal.drink.name}</h3>
                <p className="tabular-nums mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                  {reveal.drink.caffeineMg} mg caffeine · {reveal.drink.sugarG} g sugar
                </p>

                {/* Animated XP Progress Bar (GPU scaleX transform) */}
                <div className="mt-4 text-left">
                  <div className="mb-1 flex items-center justify-between font-mono text-[10px]">
                    <span style={{ color: 'var(--text-muted)' }}>
                      Level {reveal.outcome.levelBefore}
                      {reveal.outcome.levelAfter > reveal.outcome.levelBefore ? ' → LEVEL UP!' : ''}
                    </span>
                    <span className="tabular-nums font-semibold" style={{ color: reveal.drink.palette.accent }}>
                      {reveal.outcome.xpAfter} / {reveal.outcome.xpForNextLevel} XP
                    </span>
                  </div>
                  <div
                    className="h-2 w-full overflow-hidden rounded-full"
                    style={{ background: 'var(--track)' }}
                  >
                    <motion.div
                      initial={{
                        scaleX: reveal.outcome.xpBefore / Math.max(reveal.outcome.xpForNextLevel, 1)
                      }}
                      animate={{
                        scaleX:
                          revealBeat === 'settle'
                            ? reveal.outcome.xpAfter / Math.max(reveal.outcome.xpForNextLevel, 1)
                            : reveal.outcome.xpBefore / Math.max(reveal.outcome.xpForNextLevel, 1)
                      }}
                      transition={{
                        duration: skipMotion ? 0.08 : 0.45,
                        delay: skipMotion ? 0 : 0.08,
                        ease: EASE_OUT
                      }}
                      className="h-full w-full origin-left rounded-full"
                      style={{ background: reveal.drink.palette.accent }}
                    />
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      const id = reveal.drink.id;
                      clearBeatTimers();
                      setReveal(null);
                      onOpenDetail(id);
                    }}
                    className="pressable glass-panel min-h-[46px] rounded-full py-2.5 font-display text-xs font-semibold"
                  >
                    Inspect sticker
                  </button>
                  <button
                    type="button"
                    onClick={handleCloseReveal}
                    className="pressable min-h-[46px] rounded-full py-2.5 font-display text-xs font-bold"
                    style={{ background: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
                  >
                    {reveal.outcome.levelAfter > reveal.outcome.levelBefore ? 'Continue' : 'Scan another'}
                  </button>
                </div>

                {/* Subtle "Wrong flavor?" Quick-Fix Action for Scanned Barcodes */}
                {reveal.scannedBarcode && (
                  <button
                    type="button"
                    onClick={() => {
                      const code = reveal.scannedBarcode!;
                      const logId = reveal.outcome.log.id;
                      const currentName = reveal.drink.name;
                      clearBeatTimers();
                      setReveal(null);
                      setLinkSheet({
                        barcode: code,
                        mode: 'reassign',
                        logId,
                        currentDrinkName: currentName
                      });
                    }}
                    className="pressable mt-2 inline-flex min-h-[36px] items-center justify-center gap-1 rounded-full px-3 py-1 text-[11px] font-medium"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <Link2 className="h-3 w-3" /> Wrong flavor? Rebind barcode
                  </button>
                )}
              </motion.div>
            </motion.div>
          </motion.div>
        )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
};
