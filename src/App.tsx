import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from 'framer-motion';
import { Capacitor } from '@capacitor/core';
import { App as CapacitorApp } from '@capacitor/app';
import { BarcodeScanner } from '@capacitor-mlkit/barcode-scanning';
import { X } from 'lucide-react';
import type { ConsumptionLog, DrinkCatalogItem, UserSettings } from './types/drink';
import {
  WORST_CASE_CATALOG,
  buildSingleLog,
  buildWorstCaseLogs,
  type DevDatasetMode
} from './data/worstCaseFixtures';
import { DevDataToggle } from './components/DevDataToggle';
import { THEME_TOKENS } from './utils/themeTokens';
import { EASE_OUT } from './utils/motion';
import { BottomSheet } from './components/BottomSheet';
import {
  BASE_CATALOG,
  DEFAULT_SETTINGS,
  db,
  deleteConsumptionLog,
  getFullCatalog,
  getLocalDateKey,
  getSettings,
  logDrinkConsumption,
  reassignScannedLog,
  restoreConsumptionLog,
  updateSettings
} from './db/vaultDb';
import { buildUnlockedMap, computeBadges, computeStreak, computeXpAndLevel } from './utils/progression';
import { computeActiveCaffeineCurve } from './utils/caffeineCurve';
import { hideSplashScreen, syncStatusBarTheme } from './utils/nativeChrome';
import { syncSmartNotifications } from './utils/notifications';
import { syncWidgetSnapshot } from './utils/widgetBridge';
import { hapticMedium, hapticTick, setHapticsEnabled } from './utils/haptics';
import {
  playAchievementChime,
  playDetentTick,
  playSoftTap,
  setSoundEnabled
} from './utils/soundEngine';
import { preDecodeCanImages } from './utils/imagePreload';
import { dispatchBackHandlers } from './utils/backStack';
import { loadHuntList, saveHuntList } from './utils/huntList';
import { ErrorBoundary, WebGLErrorBoundary } from './components/ErrorBoundary';
import { NativeTabBar, type NavTabKey } from './components/NativeTabBar';
import { CanDetailSheet } from './components/CanDetailSheet';
import { QuickLogConfirmSheet } from './components/QuickLogConfirmSheet';
import { OnboardingSheet } from './components/OnboardingSheet';
import { LevelUpModal, type LevelUpPayload } from './components/LevelUpModal';
import { SwipeToast, type SwipeToastData } from './components/micro/SwipeToast';
import { HomeScreen } from './screens/HomeScreen';

const ThemeBackground = lazy(() =>
  import('./components/ThemeBackground').then((m) => ({ default: m.ThemeBackground }))
);

const ScannerScreen = lazy(() =>
  import('./screens/ScannerScreen').then((m) => ({ default: m.ScannerScreen }))
);
const StatsScreen = lazy(() =>
  import('./screens/StatsScreen').then((m) => ({ default: m.StatsScreen }))
);
const CalendarScreen = lazy(() =>
  import('./screens/CalendarScreen').then((m) => ({ default: m.CalendarScreen }))
);
const ThemesScreen = lazy(() =>
  import('./screens/ThemesScreen').then((m) => ({ default: m.ThemesScreen }))
);

const TAB_ORDER: NavTabKey[] = ['vault', 'scan', 'stats', 'calendar'];

interface TabTransitionCustom {
  dir: number;
  instant: boolean;
}

const tabVariants = {
  enter: ({ dir, instant }: TabTransitionCustom) => ({
    opacity: instant ? 1 : 0,
    x: instant || dir === 0 ? 0 : dir > 0 ? 18 : -18
  }),
  center: {
    opacity: 1,
    x: 0
  },
  exit: ({ dir, instant }: TabTransitionCustom) => ({
    opacity: 0,
    x: instant || dir === 0 ? 0 : dir > 0 ? -18 : 18,
    transition: { duration: instant ? 0 : 0.18, ease: EASE_OUT }
  })
};

export function App() {
  const [[tab, direction, instantTransition], setTabState] = useState<[NavTabKey, number, boolean]>([
    'vault',
    0,
    false
  ]);
  const [detailDrinkId, setDetailDrinkId] = useState<string | null>(null);
  const [themesOpen, setThemesOpen] = useState(false);
  const [quickLogSheetOpen, setQuickLogSheetOpen] = useState(false);
  const [pendingQuickLog, setPendingQuickLog] = useState(false);
  const [dataLoaded, setDataLoaded] = useState(false);
  const [activeTint, setActiveTint] = useState<string>('#95D600');
  const [catalog, setCatalog] = useState<DrinkCatalogItem[]>(BASE_CATALOG);
  const [logs, setLogs] = useState<ConsumptionLog[]>([]);
  const [devMode, setDevMode] = useState<DevDatasetMode>(() => {
    if (!import.meta.env.DEV) return 'real';
    const param = new URLSearchParams(window.location.search).get('data');
    return param === 'worst' || param === 'empty' || param === 'one' ? param : 'real';
  });

  const handleDevModeChange = (next: DevDatasetMode) => {
    setDevMode(next);
    const url = new URL(window.location.href);
    if (next === 'real') url.searchParams.delete('data');
    else url.searchParams.set('data', next);
    window.history.replaceState(null, '', url);
  };

  const worstLogs = useMemo(() => (devMode === 'worst' ? buildWorstCaseLogs() : []), [devMode]);
  const singleLog = useMemo(() => (devMode === 'one' ? buildSingleLog() : []), [devMode]);

  const effectiveCatalog = devMode === 'worst' ? WORST_CASE_CATALOG : catalog;
  const effectiveLogs =
    devMode === 'worst'
      ? worstLogs
      : devMode === 'empty'
        ? []
        : devMode === 'one'
          ? singleLog
          : logs;
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);
  const [activeToast, setActiveToast] = useState<SwipeToastData | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const toastSeqRef = useRef(0);
  const prefersReduced = useReducedMotion();
  const [levelUpPayload, setLevelUpPayload] = useState<LevelUpPayload | null>(null);
  const pendingLevelUpRef = useRef<LevelUpPayload | null>(null);
  const [huntedIds, setHuntedIds] = useState<Set<string>>(() => new Set(loadHuntList()));

  const handleToggleHunt = useCallback((drinkId: string) => {
    hapticTick();
    setHuntedIds((prev) => {
      const next = new Set(prev);
      if (next.has(drinkId)) next.delete(drinkId);
      else next.add(drinkId);
      saveHuntList(next);
      return next;
    });
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const clearScannerOverlaySync = useCallback(() => {
    document.documentElement.classList.remove('barcode-scanner-active');
    document.body.classList.remove('barcode-scanner-active');
    if (Capacitor.isNativePlatform()) {
      void BarcodeScanner.removeAllListeners().catch(() => {});
      void BarcodeScanner.stopScan().catch(() => {});
    }
  }, []);

  const navigateTab = useCallback(
    (next: NavTabKey) => {
      // Synchronously restore opaque background the instant user leaves Scan tab (zero camera bleed)
      if (next !== 'scan') {
        clearScannerOverlaySync();
      }
      setDetailDrinkId(null);
      setTabState(([prev]) => {
        if (prev === next) return [prev, 0, false];
        const dir = TAB_ORDER.indexOf(next) > TAB_ORDER.indexOf(prev) ? 1 : -1;
        // Bypass transition animation when leaving Scan so the native camera closes with zero bleed
        const instant = prev === 'scan';
        return [next, dir, instant];
      });
    },
    [clearScannerOverlaySync]
  );

  // Belt-and-suspenders guard: never allow barcode-scanner-active on non-Scan tabs
  useEffect(() => {
    if (tab !== 'scan') {
      clearScannerOverlaySync();
    }
  }, [tab, clearScannerOverlaySync]);

  // Strict Android Back-Navigation Priority Stack (NEVER quits the app):
  // 1. Close any open sheet/modal (or reset Vault Grid/filter to default Flow) via LIFO backStack
  // 2. Else if on Scan / Stats / Calendar -> stop scanner & navigate to Vault
  // 3. Else already on default Vault Flow -> consume event (never call App.exitApp())
  const tabRef = useRef<NavTabKey>(tab);
  tabRef.current = tab;

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let active = true;
    let removeBackListener: (() => void) | null = null;

    void CapacitorApp.addListener('backButton', () => {
      if (!active) return;
      if (dispatchBackHandlers()) return;
      if (tabRef.current !== 'vault') {
        clearScannerOverlaySync();
        navigateTab('vault');
      }
      // Intentionally never call CapacitorApp.exitApp()
    })
      .then((handle) => {
        if (!active) {
          void handle.remove();
        } else {
          removeBackListener = () => {
            void handle.remove();
          };
        }
      })
      .catch(() => {});

    return () => {
      active = false;
      removeBackListener?.();
    };
  }, [clearScannerOverlaySync, navigateTab]);

  const loadAll = useCallback(async () => {
    const [cat, allLogs, userSettings] = await Promise.all([
      getFullCatalog(),
      db.logs.toArray(),
      getSettings()
    ]);
    setCatalog(cat);
    setLogs(allLogs);
    setSettings(userSettings);
    setHuntedIds(new Set(loadHuntList()));
    setDataLoaded(true);
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    setSoundEnabled(settings.soundEnabled !== false);
    setHapticsEnabled(settings.hapticsEnabled !== false);
  }, [settings.soundEnabled, settings.hapticsEnabled]);

  useEffect(() => {
    const initialUrls = effectiveCatalog
      .slice(0, 12)
      .map((item) => item.imageUrl)
      .filter(Boolean);
    preDecodeCanImages(initialUrls);
  }, [effectiveCatalog]);

  useEffect(() => {
    const cfg = THEME_TOKENS[settings.theme];
    document.documentElement.setAttribute('data-theme', settings.theme);
    const meta = document.getElementById('vv-theme-color');
    if (meta) {
      meta.setAttribute('content', cfg.bg);
    }
    void syncStatusBarTheme(cfg.light, cfg.bg);
  }, [settings.theme]);

  useEffect(() => {
    if (!dataLoaded) return;
    void hideSplashScreen();
  }, [dataLoaded]);

  useEffect(() => {
    if (!dataLoaded) return;
    const todayKey = getLocalDateKey(new Date());
    const todayCaffeineMg = logs
      .filter((l) => l.dateKey === todayKey)
      .reduce((acc, l) => acc + (l.caffeineMg || 0), 0);
    const { nowMg: activeCaffeineMg } = computeActiveCaffeineCurve(logs);
    const { currentStreak } = computeStreak(logs);
    const accentHex = THEME_TOKENS[settings.theme].accent;

    void syncSmartNotifications({ logs, settings, currentStreak });
    void syncWidgetSnapshot({
      todayCaffeineMg,
      dailyLimitMg: settings.dailyCaffeineLimitMg,
      activeCaffeineMg,
      streakDays: currentStreak,
      accentHex
    });
  }, [dataLoaded, logs, settings]);

  const unlockedStates = useMemo(
    () => buildUnlockedMap(effectiveCatalog, effectiveLogs),
    [effectiveCatalog, effectiveLogs]
  );

  const topFavorite = useMemo(
    () =>
      [...unlockedStates]
        .filter((u) => u.count > 0)
        .sort((a, b) => b.count - a.count || (b.lastDrankAt ?? 0) - (a.lastDrankAt ?? 0))[0] ?? null,
    [unlockedStates]
  );

  const handleDeepLinkUrl = useCallback(
    (rawUrl: string | undefined) => {
      if (!rawUrl) return;
      const normalized = rawUrl.trim().toLowerCase();
      if (normalized.startsWith('voltvault://scan')) {
        setThemesOpen(false);
        setQuickLogSheetOpen(false);
        setPendingQuickLog(false);
        navigateTab('scan');
      } else if (normalized.startsWith('voltvault://quick-log')) {
        setThemesOpen(false);
        navigateTab('vault');
        setPendingQuickLog(true);
      }
    },
    [navigateTab]
  );

  // Listen for native Android App Shortcuts on both cold start and warm resume
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let active = true;
    let removeListener: (() => void) | null = null;

    void CapacitorApp.getLaunchUrl()
      .then((res) => {
        if (active && res?.url) {
          handleDeepLinkUrl(res.url);
        }
      })
      .catch(() => {});

    void CapacitorApp.addListener('appUrlOpen', ({ url }) => {
      if (active) handleDeepLinkUrl(url);
    })
      .then((handle) => {
        if (!active) {
          void handle.remove();
        } else {
          removeListener = () => {
            void handle.remove();
          };
        }
      })
      .catch(() => {});

    return () => {
      active = false;
      removeListener?.();
    };
  }, [handleDeepLinkUrl]);

  // Resolve pending Quick-Log shortcut once IndexedDB logs have loaded
  useEffect(() => {
    if (!pendingQuickLog || !dataLoaded) return;
    setPendingQuickLog(false);
    if (topFavorite) {
      setQuickLogSheetOpen(true);
    } else {
      showToast('Scan your first can to unlock Quick-Log');
    }
  }, [pendingQuickLog, dataLoaded, topFavorite]);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setActiveToast(null);
  }, []);

  const pushToast = useCallback(
    (
      data: Omit<SwipeToastData, 'id'>,
      durationMs = 2600
    ) => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      const id = ++toastSeqRef.current;
      setActiveToast({ ...data, id });
      toastTimerRef.current = window.setTimeout(() => {
        setActiveToast((curr) => (curr?.id === id ? null : curr));
        toastTimerRef.current = null;
      }, durationMs);
    },
    []
  );

  const showToast = useCallback(
    (msg: string, tone: SwipeToastData['tone'] = 'default') => {
      pushToast({ message: msg, tone }, tone === 'achievement' ? 3600 : 2400);
    },
    [pushToast]
  );

  const flushPendingLevelUp = useCallback(() => {
    if (pendingLevelUpRef.current) {
      const next = pendingLevelUpRef.current;
      pendingLevelUpRef.current = null;
      setLevelUpPayload(next);
    }
  }, []);

  const handleLogDrink = async (
    drink: DrinkCatalogItem,
    barcode?: string,
    options?: { deferLevelUp?: boolean; customDateKey?: string; suppressToast?: boolean }
  ) => {
    const before = computeXpAndLevel(logs);
    const badgesBefore = new Set(
      computeBadges(buildUnlockedMap(catalog, logs), logs)
        .filter((b) => b.unlocked)
        .map((b) => b.id)
    );
    const entry = await logDrinkConsumption(drink, barcode, options?.customDateKey);
    const nextLogs = [...logs, entry];
    const after = computeXpAndLevel(nextLogs);
    const newlyEarnedBadge = computeBadges(buildUnlockedMap(catalog, nextLogs), nextLogs).find(
      (b) => b.unlocked && !badgesBefore.has(b.id)
    );
    await loadAll();

    // Auto-clear from Hunt List when a hunted drink is unlocked for the first time
    const wasHuntComplete = entry.wasFirstUnlock && huntedIds.has(drink.id);
    if (huntedIds.has(drink.id)) {
      setHuntedIds((prev) => {
        if (!prev.has(drink.id)) return prev;
        const next = new Set(prev);
        next.delete(drink.id);
        saveHuntList(next);
        return next;
      });
    }

    if (newlyEarnedBadge) {
      hapticTick();
      playAchievementChime();
      showToast(`Achievement: ${newlyEarnedBadge.title}`, 'achievement');
    } else if (!options?.deferLevelUp && !options?.suppressToast) {
      hapticMedium();
      showToast(
        options?.customDateKey
          ? `Logged ${drink.name} (${options.customDateKey})`
          : wasHuntComplete
            ? `Hunt Complete: ${drink.name} (+${entry.xpAwarded} XP)`
            : entry.wasFirstUnlock
              ? `Unlocked ${drink.name} (+${entry.xpAwarded} XP)`
              : `Logged ${drink.name} (+${entry.xpAwarded} XP)`
      );
    }

    if (after.level > before.level) {
      const payload: LevelUpPayload = {
        fromLevel: before.level,
        toLevel: after.level,
        rankTitle: after.rankTitle,
        accentColor: THEME_TOKENS[settings.theme].accent
      };
      if (options?.deferLevelUp) {
        pendingLevelUpRef.current = payload;
      } else {
        setLevelUpPayload(payload);
      }
    }

    return {
      log: entry,
      xpBefore: before.xpInCurrentLevel,
      xpAfter: after.level > before.level ? before.xpForNextLevel : after.xpInCurrentLevel,
      xpForNextLevel: before.xpForNextLevel,
      levelBefore: before.level,
      levelAfter: after.level,
      wasHuntComplete
    };
  };

  const handleReassignScan = async (
    logId: number | undefined,
    barcode: string,
    newDrink: DrinkCatalogItem
  ) => {
    const before = computeXpAndLevel(logs.filter((l) => l.id !== logId));
    const entry = await reassignScannedLog(logId, barcode, newDrink);
    const updatedLogs = await db.logs.toArray();
    const after = computeXpAndLevel(updatedLogs);
    await loadAll();
    hapticMedium();
    showToast(`Rebound ${barcode} → ${newDrink.name}`);

    return {
      log: entry,
      xpBefore: before.xpInCurrentLevel,
      xpAfter: after.level > before.level ? before.xpForNextLevel : after.xpInCurrentLevel,
      xpForNextLevel: before.xpForNextLevel,
      levelBefore: before.level,
      levelAfter: after.level
    };
  };

  const handleQuickLog = async (drinkId: string) => {
    const drink = catalog.find((d) => d.id === drinkId);
    if (!drink) return;
    playSoftTap();
    await handleLogDrink(drink);
  };

  const handleQuickLogFavorite = async (drinkId: string): Promise<number | undefined> => {
    const drink = catalog.find((d) => d.id === drinkId);
    if (!drink) return undefined;
    hapticTick();
    playSoftTap();
    const res = await handleLogDrink(drink, undefined, { suppressToast: true });
    pushToast(
      {
        message: 'Logged',
        highlight: drink.name,
        tone: 'undo',
        actionLabel: 'Undo',
        onAction: () => {
          if (res.log.id !== undefined) {
            void handleUndoLogById(res.log.id);
          }
        }
      },
      3800
    );
    return res.log.id;
  };

  const handleUndoLogById = async (logId: number) => {
    dismissToast();
    await deleteConsumptionLog(logId);
    await loadAll();
    hapticTick();
  };

  const handleBackdateLog = async (drink: DrinkCatalogItem, dateKey: string) => {
    await handleLogDrink(drink, undefined, { customDateKey: dateKey });
  };

  const handleDeleteLog = async (entry: ConsumptionLog) => {
    if (entry.id === undefined) return;
    const drinkName = catalog.find((d) => d.id === entry.drinkId)?.name ?? entry.drinkId;
    await deleteConsumptionLog(entry.id);
    await loadAll();
    hapticMedium();

    pushToast(
      {
        message: 'Removed',
        highlight: drinkName,
        tone: 'undo',
        actionLabel: 'Undo',
        onAction: () => {
          dismissToast();
          void restoreConsumptionLog(entry).then(() => {
            void loadAll();
            hapticTick();
          });
        }
      },
      4200
    );
  };

  const handleUpdateSettings = async (patch: Partial<UserSettings>) => {
    const next = await updateSettings(patch);
    setSettings(next);
  };

  const activeDetailState = detailDrinkId
    ? unlockedStates.find((u) => u.drink.id === detailDrinkId) ?? null
    : null;

  const themeCfg = THEME_TOKENS[settings.theme];
  const onboardingOpen = dataLoaded && logs.length === 0 && !settings.onboardingCompleted;
  const anySheetOpen =
    Boolean(activeDetailState) || themesOpen || quickLogSheetOpen || onboardingOpen;
  const tabTransitionCustom: TabTransitionCustom = {
    dir: direction,
    instant: instantTransition
  };

  const staticGradient = (
    <div
      className="ambient-tint pointer-events-none fixed inset-0 z-0 transition-opacity duration-300"
      style={{
        background: `radial-gradient(circle at 80% 16%, color-mix(in srgb, ${activeTint} ${themeCfg.light ? '14%' : '20%'}, transparent), transparent 60%)`
      }}
    />
  );

  return (
    <MotionConfig reducedMotion="user">
      <div className="app-shell relative h-[100dvh] w-full overflow-hidden">
        {/* Single Shared OGL Themed Background (Unmounted on Scan tab, reduced-motion, or when toggled off) */}
        {tab !== 'scan' && settings.animatedBackgrounds !== false && !prefersReduced ? (
          <ErrorBoundary resetKey={settings.theme} fallback={staticGradient}>
            <Suspense fallback={staticGradient}>
              <ThemeBackground theme={settings.theme} />
            </Suspense>
          </ErrorBoundary>
        ) : (
          staticGradient
        )}

        {/* Locked 100dvh Safe-Area Viewport (Single Controlled Scroll Container) */}
        <motion.main
          animate={{
            scale: anySheetOpen ? 0.965 : 1
          }}
          transition={{ type: 'spring', bounce: 0, duration: 0.32 }}
          className="main-safe relative z-10 mx-auto flex w-full max-w-md flex-col px-4"
        >
          <AnimatePresence mode="popLayout" custom={tabTransitionCustom} initial={false}>
            <motion.div
              key={tab}
              custom={tabTransitionCustom}
              variants={tabVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: instantTransition ? 0 : 0.18, ease: EASE_OUT }}
              className="w-full"
            >
              {tab === 'vault' && (
                <HomeScreen
                  unlockedStates={unlockedStates}
                  logs={effectiveLogs}
                  settings={settings}
                  isLight={themeCfg.light}
                  huntedIds={huntedIds}
                  onToggleHunt={handleToggleHunt}
                  onOpenDetail={(id) => setDetailDrinkId(id)}
                  onQuickLog={(id) => void handleQuickLog(id)}
                  onQuickLogFavorite={(id) => handleQuickLogFavorite(id)}
                  onUndoQuickLog={(logId) => void handleUndoLogById(logId)}
                  onOpenScanner={() => navigateTab('scan')}
                  onOpenThemes={() => setThemesOpen(true)}
                  onActiveTintChange={setActiveTint}
                  onCanSnap={playDetentTick}
                  onFilterSwitch={playSoftTap}
                  renderGalleryWrapper={(gallery, fallback) => (
                    <WebGLErrorBoundary resetKey={settings.theme} fallback={fallback}>
                      {gallery}
                    </WebGLErrorBoundary>
                  )}
                />
              )}
              {tab === 'scan' && (
                <Suspense fallback={null}>
                  <ScannerScreen
                    catalog={effectiveCatalog}
                    isLight={themeCfg.light}
                    onLogDrink={(drink, barcode) =>
                      handleLogDrink(drink, barcode, { deferLevelUp: true })
                    }
                    onReassignScan={handleReassignScan}
                    onOpenDetail={(id) => {
                      setDetailDrinkId(id);
                      flushPendingLevelUp();
                    }}
                    onRevealClosed={flushPendingLevelUp}
                  />
                </Suspense>
              )}
              {tab === 'stats' && (
                <Suspense fallback={null}>
                  <StatsScreen
                    logs={effectiveLogs}
                    unlockedStates={unlockedStates}
                    settings={settings}
                    isLight={themeCfg.light}
                    onOpenDetail={(id) => setDetailDrinkId(id)}
                  />
                </Suspense>
              )}
              {tab === 'calendar' && (
                <Suspense fallback={null}>
                  <CalendarScreen
                    logs={effectiveLogs}
                    catalog={effectiveCatalog}
                    settings={settings}
                    onOpenDetail={(id) => setDetailDrinkId(id)}
                    onDeleteLog={(entry) => void handleDeleteLog(entry)}
                    onBackdateLog={(drink, dateKey) => void handleBackdateLog(drink, dateKey)}
                  />
                </Suspense>
              )}
            </motion.div>
          </AnimatePresence>
        </motion.main>

        {/* Draggable Bottom Sheet Can Inspector */}
        <CanDetailSheet
          state={activeDetailState}
          isLight={themeCfg.light}
          isHunted={activeDetailState ? huntedIds.has(activeDetailState.drink.id) : false}
          onToggleHunt={handleToggleHunt}
          onClose={() => setDetailDrinkId(null)}
          onQuickLog={(id) => void handleQuickLog(id)}
          onOpenScanner={() => navigateTab('scan')}
        />

        {/* Android App Shortcut Quick-Log Confirmation Sheet */}
        <QuickLogConfirmSheet
          open={quickLogSheetOpen}
          favorite={topFavorite}
          onClose={() => setQuickLogSheetOpen(false)}
          onConfirm={(id) => void handleQuickLogFavorite(id)}
        />

        {/* Settings Slide-Up Sheet (Swipe-Down Anywhere) */}
        <BottomSheet
          open={themesOpen}
          sheetKey="themes-sheet-overlay"
          maxHeightClass="max-h-[88dvh]"
          onClose={() => setThemesOpen(false)}
          header={
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                Settings
              </span>
              <button
                type="button"
                aria-label="Close settings"
                onClick={() => setThemesOpen(false)}
                className="pressable flex h-11 w-11 items-center justify-center rounded-full"
                style={{ background: 'var(--track)' }}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          }
        >
          <Suspense fallback={null}>
            <ThemesScreen
              settings={settings}
              totalScans={effectiveLogs.length}
              catalog={effectiveCatalog}
              onUpdateSettings={(p) => void handleUpdateSettings(p)}
              onDataImported={() => void loadAll()}
            />
          </Suspense>
        </BottomSheet>

        {/* First-Run Onboarding Sheet (fresh install only: 0 logs and not yet completed) */}
        <OnboardingSheet
          open={onboardingOpen}
          settings={settings}
          onUpdateSettings={(p) => void handleUpdateSettings(p)}
          onComplete={() => void handleUpdateSettings({ onboardingCompleted: true })}
        />

        {/* Dedicated Level-Up Celebration Modal */}
        <LevelUpModal
          payload={levelUpPayload}
          onContinue={() => setLevelUpPayload(null)}
        />

        {/* Unified Bottom-Rising SwipeToast (Undo, Quick-Log, Achievements) */}
        <SwipeToast toast={activeToast} onDismiss={dismissToast} />

        {/* Soft bottom scroll-edge fade behind floating tab bar */}
        <div
          className="bottom-edge-fade pointer-events-none fixed bottom-0 left-0 right-0 z-30 h-24"
          style={{
            background: `linear-gradient(to top, ${themeCfg.bg} 20%, transparent 100%)`
          }}
        />

        {/* Dev-only worst-case dataset toggle (stripped from production builds) */}
        {import.meta.env.DEV && (
          <DevDataToggle mode={devMode} onChange={handleDevModeChange} />
        )}

        {/* Floating Translucent Native Bottom Tab Bar (Vault, Scan, Stats, Calendar) */}
        <NativeTabBar activeTab={tab} onSelect={navigateTab} />
      </div>
    </MotionConfig>
  );
}

export default App;
