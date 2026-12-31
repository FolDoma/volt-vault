import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Barcode,
  Bell,
  Check,
  Clock,
  Database,
  Download,
  Flame,
  Info,
  Moon,
  Palette,
  Shield,
  Sparkles,
  Trash2,
  Upload,
  Vibrate,
  Volume2
} from 'lucide-react';
import type {
  CustomBarcodeLink,
  DrinkCatalogItem,
  UserSettings
} from '../types/drink';
import {
  BASE_CATALOG,
  db,
  deleteBarcodeLink,
  estimateStorageBytes,
  exportVaultBackup,
  getAllBarcodeLinks,
  getFullCatalog,
  importVaultBackup,
  updateBarcodeLink,
  validateVaultBackup,
  type VaultBackupValidation
} from '../db/vaultDb';
import { hapticMedium, hapticTick } from '../utils/haptics';
import {
  cancelAllVoltNotifications,
  requestNotificationPermission
} from '../utils/notifications';
import { THEME_OPTIONS, type ThemeOption } from '../utils/themeOptions';
import { ScrubField } from '../components/micro/ScrubField';

export { THEME_OPTIONS, type ThemeOption };

export interface ThemesScreenProps {
  settings: UserSettings;
  onUpdateSettings: (patch: Partial<UserSettings>) => void;
  onDataImported: () => void;
  totalScans?: number;
  catalog?: DrinkCatalogItem[];
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatExportDate(iso?: string): string | null {
  if (!iso) return null;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  });
}

interface SettingToggleRowProps {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  checked: boolean;
  ariaLabel: string;
  onToggle: () => void;
}

const SettingToggleRow: React.FC<SettingToggleRowProps> = ({
  icon,
  title,
  subtitle,
  checked,
  ariaLabel,
  onToggle
}) => (
  <div className="flex min-h-[56px] items-center justify-between gap-3 py-1">
    <div className="min-w-0 flex-1">
      <div className="flex items-center gap-2 font-display text-sm font-bold leading-tight">
        {icon}
        <span className="truncate">{title}</span>
      </div>
      <p className="mt-0.5 text-[11px] leading-snug" style={{ color: 'var(--text-muted)' }}>
        {subtitle}
      </p>
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      onClick={onToggle}
      className="pressable relative flex h-11 w-14 shrink-0 items-center justify-center rounded-full"
    >
      <span
        className="relative flex h-8 w-14 items-center rounded-full p-1 transition-colors"
        style={{ background: checked ? 'var(--accent)' : 'var(--track)' }}
      >
        <span
          className="h-6 w-6 rounded-full bg-white shadow transition-transform duration-200"
          style={{
            transform: checked ? 'translate3d(24px, 0, 0)' : 'translate3d(0, 0, 0)'
          }}
        />
      </span>
    </button>
  </div>
);

interface SectionLabelProps {
  children: React.ReactNode;
}

const SectionLabel: React.FC<SectionLabelProps> = ({ children }) => (
  <div
    className="px-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider"
    style={{ color: 'var(--text-muted)' }}
  >
    {children}
  </div>
);

export const ThemesScreen: React.FC<ThemesScreenProps> = ({
  settings,
  onUpdateSettings,
  onDataImported,
  totalScans,
  catalog
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [backupStatus, setBackupStatus] = useState<{
    tone: 'ok' | 'error';
    text: string;
  } | null>(null);
  const [pendingImport, setPendingImport] = useState<{
    rawJson: string;
    fileName: string;
    summary: VaultBackupValidation;
  } | null>(null);
  const [importing, setImporting] = useState(false);
  const [notifPermissionNotice, setNotifPermissionNotice] = useState<string | null>(null);

  const [barcodeLinks, setBarcodeLinks] = useState<CustomBarcodeLink[]>([]);
  const [fallbackCatalog, setFallbackCatalog] = useState<DrinkCatalogItem[]>(BASE_CATALOG);
  const [fallbackScans, setFallbackScans] = useState<number>(0);
  const [storageBytes, setStorageBytes] = useState<number>(0);

  const resolvedCatalog = catalog ?? fallbackCatalog;
  const resolvedTotalScans = totalScans ?? fallbackScans;

  const sortedCatalog = useMemo(
    () =>
      [...resolvedCatalog].sort(
        (a, b) => a.brand.localeCompare(b.brand) || a.name.localeCompare(b.name)
      ),
    [resolvedCatalog]
  );

  const drinkNameMap = useMemo(() => {
    const map = new Map<string, DrinkCatalogItem>();
    for (const item of resolvedCatalog) {
      map.set(item.id, item);
    }
    return map;
  }, [resolvedCatalog]);

  const refreshMetadata = useCallback(async () => {
    const [links, bytes, fullCat, scansCount] = await Promise.all([
      getAllBarcodeLinks(),
      estimateStorageBytes(),
      catalog ? Promise.resolve(null) : getFullCatalog(),
      totalScans === undefined ? db.logs.count() : Promise.resolve(null)
    ]);
    setBarcodeLinks(links);
    setStorageBytes(bytes);
    if (fullCat) setFallbackCatalog(fullCat);
    if (scansCount !== null) setFallbackScans(scansCount);
  }, [catalog, totalScans]);

  useEffect(() => {
    void refreshMetadata();
  }, [refreshMetadata]);

  const maybeTick = () => {
    if (settings.hapticsEnabled !== false) {
      hapticTick();
    }
  };

  const handleExport = async () => {
    maybeTick();
    try {
      const json = await exportVaultBackup();
      const fileName = `voltvault-backup-${new Date().toISOString().slice(0, 10)}.json`;
      const blob = new Blob([json], { type: 'application/json' });
      const file = new File([blob], fileName, { type: 'application/json' });

      const nav = navigator as Navigator & {
        canShare?: (data: ShareData) => boolean;
      };

      if (typeof nav.share === 'function' && (!nav.canShare || nav.canShare({ files: [file] }))) {
        try {
          await nav.share({
            files: [file],
            title: 'VoltVault Backup',
            text: 'VoltVault offline collection backup'
          });
          setBackupStatus({ tone: 'ok', text: `Shared ${fileName}.` });
          return;
        } catch (shareErr) {
          if (shareErr instanceof Error && shareErr.name === 'AbortError') {
            return;
          }
          // Fall through to anchor download if Web Share fails
        }
      }

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.click();
      URL.revokeObjectURL(url);
      setBackupStatus({ tone: 'ok', text: `Exported ${fileName}.` });
    } catch (err) {
      setBackupStatus({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Failed to export backup.'
      });
    }
  };

  const handleSelectImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const rawJson = await file.text();
      const summary = validateVaultBackup(rawJson);
      maybeTick();
      setBackupStatus(null);
      setPendingImport({ rawJson, fileName: file.name, summary });
    } catch (err) {
      setPendingImport(null);
      setBackupStatus({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Invalid backup file.'
      });
    }
  };

  const handleConfirmImport = async () => {
    if (!pendingImport || importing) return;
    setImporting(true);
    try {
      const { logsImported } = await importVaultBackup(pendingImport.rawJson);
      if (settings.hapticsEnabled !== false) hapticMedium();
      setPendingImport(null);
      setBackupStatus({
        tone: 'ok',
        text: `Restored ${logsImported} ${logsImported === 1 ? 'scan' : 'scans'} from backup.`
      });
      await refreshMetadata();
      onDataImported();
    } catch (err) {
      setBackupStatus({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Failed to restore backup.'
      });
    } finally {
      setImporting(false);
    }
  };

  const handleReassignBarcode = async (barcode: string, nextDrinkId: string) => {
    maybeTick();
    await updateBarcodeLink(barcode, nextDrinkId);
    await refreshMetadata();
  };

  const handleDeleteBarcode = async (barcode: string) => {
    if (settings.hapticsEnabled !== false) hapticMedium();
    await deleteBarcodeLink(barcode);
    await refreshMetadata();
  };

  const handleToggleMasterNotifications = async () => {
    maybeTick();
    if (settings.notificationsEnabled) {
      setNotifPermissionNotice(null);
      onUpdateSettings({ notificationsEnabled: false });
      await cancelAllVoltNotifications();
      return;
    }

    const granted = await requestNotificationPermission();
    if (!granted) {
      setNotifPermissionNotice(
        'Notification permission was denied. Enable notifications for VoltVault in Android Settings to use smart alerts.'
      );
      onUpdateSettings({ notificationsEnabled: false });
      return;
    }

    setNotifPermissionNotice(null);
    onUpdateSettings({ notificationsEnabled: true });
  };

  const formattedPendingDate = formatExportDate(pendingImport?.summary.exportedAt);

  return (
    <div className="space-y-5 pb-3">
      <div>
        <h1 className="display-heading text-2xl font-bold">
          Settings & <span style={{ color: 'var(--accent)' }}>Control Hub</span>
        </h1>
        <p className="mt-0.5 text-xs" style={{ color: 'var(--text-muted)' }}>
          Appearance, daily targets, feedback, custom barcodes, and local backups
        </p>
      </div>

      {/* 1. APPEARANCE */}
      <section className="space-y-2">
        <SectionLabel>Appearance</SectionLabel>
        <div className="glass-panel space-y-3 rounded-3xl p-4">
          <SettingToggleRow
            icon={<Sparkles className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />}
            title="Animated Backgrounds"
            subtitle="Ambient shader per theme. Turn off for static gradients to save battery."
            checked={settings.animatedBackgrounds !== false}
            ariaLabel="Toggle animated backgrounds"
            onToggle={() => {
              maybeTick();
              onUpdateSettings({
                animatedBackgrounds: settings.animatedBackgrounds === false
              });
            }}
          />

          <div className="border-t pt-3" style={{ borderColor: 'var(--border)' }}>
            <div className="mb-2.5 flex items-center gap-2 font-display text-sm font-bold">
              <Palette className="h-4 w-4" style={{ color: 'var(--accent)' }} />
              <span>Theme</span>
            </div>

            <div className="space-y-2">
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
                    className="pressable flex min-h-[56px] w-full items-center gap-3 rounded-2xl border p-3 text-left transition-colors"
                    style={{
                      background: active ? 'var(--glass-strong)' : 'transparent',
                      borderColor: active ? 'var(--accent)' : 'var(--border)'
                    }}
                  >
                    <span
                      className="relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl border"
                      style={{
                        background: t.surface,
                        borderColor: t.light
                          ? 'rgba(15,23,42,0.14)'
                          : 'rgba(255,255,255,0.14)'
                      }}
                    >
                      <span
                        className="h-3.5 w-3.5 rounded-full"
                        style={{
                          background: `linear-gradient(135deg, ${t.accent} 0%, ${t.accent2} 100%)`
                        }}
                      />
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold leading-tight">{t.name}</div>
                      <div
                        className="mt-0.5 truncate text-[11px]"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {t.subtitle}
                      </div>
                    </div>

                    {active && (
                      <span
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full"
                        style={{ background: 'var(--accent)', color: 'var(--on-accent)' }}
                      >
                        <Check className="h-3.5 w-3.5" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* 2. DAILY LIMITS */}
      <section className="space-y-2">
        <SectionLabel>Daily Limits</SectionLabel>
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
            helperText="EFSA recommends up to 400 mg/day for healthy adults (≈ 2.5 standard 500 ml cans)."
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
              helperText="WHO adult reference is 50 g/day of free sugars. Progress rings shift calmly at 75% and 100%."
              onChange={(val) => onUpdateSettings({ dailySugarLimitG: val })}
            />
          </div>
        </div>
      </section>

      {/* 3. FEEDBACK */}
      <section className="space-y-2">
        <SectionLabel>Feedback</SectionLabel>
        <div className="glass-panel divide-y rounded-3xl px-4 py-2" style={{ borderColor: 'var(--border)' }}>
          <div className="py-1.5">
            <SettingToggleRow
              icon={<Volume2 className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />}
              title="Sound SFX"
              subtitle="Crisp audio cues for barcode lock, unlocks, and level-up moments."
              checked={settings.soundEnabled !== false}
              ariaLabel="Toggle sound effects"
              onToggle={() => {
                maybeTick();
                onUpdateSettings({ soundEnabled: settings.soundEnabled === false });
              }}
            />
          </div>
          <div className="py-1.5" style={{ borderColor: 'var(--border)' }}>
            <SettingToggleRow
              icon={<Vibrate className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />}
              title="Haptics"
              subtitle="Tactile ticks for scrubbing, quick-logging, and foil reveal bursts."
              checked={settings.hapticsEnabled !== false}
              ariaLabel="Toggle haptic feedback"
              onToggle={() => {
                const next = settings.hapticsEnabled === false;
                if (next) hapticTick();
                onUpdateSettings({ hapticsEnabled: next });
              }}
            />
          </div>
        </div>
      </section>

      {/* 4. NOTIFICATIONS */}
      <section className="space-y-2">
        <SectionLabel>Notifications</SectionLabel>
        <div
          className="glass-panel divide-y rounded-3xl px-4 py-2"
          style={{ borderColor: 'var(--border)' }}
        >
          <div className="py-1.5">
            <SettingToggleRow
              icon={<Bell className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />}
              title="Notifications"
              subtitle="Local sleep-safe and streak-saver reminders — 100% on-device."
              checked={Boolean(settings.notificationsEnabled)}
              ariaLabel="Toggle notifications"
              onToggle={() => void handleToggleMasterNotifications()}
            />
            {notifPermissionNotice && (
              <div
                className="mt-2 flex items-start gap-2 rounded-2xl border px-3 py-2 text-[11px] leading-snug"
                style={{
                  borderColor: 'var(--warn)',
                  background: 'var(--glass-strong)',
                  color: 'var(--text-muted)'
                }}
              >
                <AlertTriangle
                  className="mt-0.5 h-3.5 w-3.5 shrink-0"
                  style={{ color: 'var(--warn)' }}
                />
                <span>{notifPermissionNotice}</span>
              </div>
            )}
          </div>

          {settings.notificationsEnabled && (
            <>
              <div className="py-1.5" style={{ borderColor: 'var(--border)' }}>
                <SettingToggleRow
                  icon={<Moon className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />}
                  title="Sleep-Safe Alert"
                  subtitle="Notify once active caffeine clears below 50 mg."
                  checked={settings.sleepSafeAlertEnabled !== false}
                  ariaLabel="Toggle sleep-safe alert"
                  onToggle={() => {
                    maybeTick();
                    onUpdateSettings({
                      sleepSafeAlertEnabled: settings.sleepSafeAlertEnabled === false
                    });
                  }}
                />
              </div>

              <div className="py-1.5" style={{ borderColor: 'var(--border)' }}>
                <SettingToggleRow
                  icon={<Flame className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />}
                  title="Evening Streak Saver"
                  subtitle="Remind before midnight if your streak is active and unlogged today."
                  checked={settings.streakReminderEnabled !== false}
                  ariaLabel="Toggle evening streak saver"
                  onToggle={() => {
                    maybeTick();
                    onUpdateSettings({
                      streakReminderEnabled: settings.streakReminderEnabled === false
                    });
                  }}
                />

                <div className="mt-2 flex items-center justify-between gap-3 pb-1">
                  <label
                    htmlFor="streak-reminder-time"
                    className="flex items-center gap-2 text-xs font-medium"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <Clock className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                    <span>Reminder Time</span>
                  </label>
                  <input
                    id="streak-reminder-time"
                    type="time"
                    value={settings.streakReminderTime ?? '20:30'}
                    disabled={settings.streakReminderEnabled === false}
                    onChange={(e) => {
                      const next = e.target.value || '20:30';
                      onUpdateSettings({ streakReminderTime: next });
                    }}
                    className="min-h-[44px] rounded-xl border px-3 py-2 font-mono text-[16px] font-semibold outline-none disabled:opacity-50"
                    style={{
                      background: 'var(--surface-solid)',
                      borderColor: 'var(--border)',
                      color: 'var(--text)'
                    }}
                  />
                </div>
              </div>
            </>
          )}
        </div>
      </section>

      {/* 5. CUSTOM BARCODES MANAGER */}
      <section className="space-y-2">
        <div className="flex items-center justify-between px-1.5">
          <span
            className="font-mono text-[11px] font-semibold uppercase tracking-wider"
            style={{ color: 'var(--text-muted)' }}
          >
            Custom Barcodes
          </span>
          <span
            className="tabular-nums font-mono text-[11px]"
            style={{ color: 'var(--text-muted)' }}
          >
            {barcodeLinks.length} bound
          </span>
        </div>

        <div className="glass-panel rounded-3xl p-4">
          {barcodeLinks.length === 0 ? (
            <div className="flex items-start gap-2.5 py-1">
              <Barcode
                className="mt-0.5 h-4 w-4 shrink-0"
                style={{ color: 'var(--text-muted)' }}
              />
              <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                No custom barcode links yet. Reassigning a scanned can or binding an unknown EAN
                saves it here for instant management.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {barcodeLinks.map((link) => {
                const drink = drinkNameMap.get(link.drinkId);
                return (
                  <div
                    key={link.barcode}
                    className="rounded-2xl border p-3"
                    style={{
                      borderColor: 'var(--border)',
                      background: 'var(--glass-strong)'
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-semibold leading-tight">
                          {drink?.name ?? link.drinkId}
                        </div>
                        <div
                          className="tabular-nums mt-0.5 font-mono text-[11px]"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          {link.barcode}
                        </div>
                      </div>
                      <button
                        type="button"
                        aria-label={`Delete barcode ${link.barcode}`}
                        onClick={() => void handleDeleteBarcode(link.barcode)}
                        className="pressable flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border"
                        style={{
                          borderColor: 'var(--border)',
                          color: 'var(--danger)'
                        }}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="mt-2.5" data-sheet-no-drag>
                      <label className="sr-only" htmlFor={`barcode-select-${link.barcode}`}>
                        Reassign barcode {link.barcode}
                      </label>
                      <select
                        id={`barcode-select-${link.barcode}`}
                        value={link.drinkId}
                        onChange={(e) => void handleReassignBarcode(link.barcode, e.target.value)}
                        className="min-h-[44px] w-full rounded-xl border px-3 py-2 text-xs font-medium outline-none"
                        style={{
                          background: 'var(--surface-solid)',
                          borderColor: 'var(--border)',
                          color: 'var(--text)'
                        }}
                      >
                        {!drink && <option value={link.drinkId}>{link.drinkId}</option>}
                        {sortedCatalog.map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.name} ({item.brand.toUpperCase()})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* 6. BACKUP & RESTORE */}
      <section className="space-y-2">
        <SectionLabel>Backup & Restore</SectionLabel>
        <div className="glass-panel space-y-3 rounded-3xl p-4">
          <div className="flex items-start gap-2.5">
            <Database className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
            <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              Export your logs, hunt list, custom drinks, barcode links, and settings as a single
              local JSON file.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => void handleExport()}
              className="pressable glass-panel-strong flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl px-3 py-2.5 font-display text-xs font-bold"
            >
              <Download className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
              <span>Export Backup</span>
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="pressable glass-panel-strong flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl px-3 py-2.5 font-display text-xs font-bold"
            >
              <Upload className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
              <span>Import Backup</span>
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              onChange={(e) => void handleSelectImportFile(e)}
              className="hidden"
            />
          </div>

          {/* Inline Restore Confirmation Card */}
          {pendingImport && (
            <div
              className="space-y-3 rounded-2xl border p-3.5"
              style={{
                borderColor: 'var(--warn)',
                background: 'var(--glass-strong)'
              }}
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0"
                  style={{ color: 'var(--warn)' }}
                />
                <div className="min-w-0 flex-1">
                  <div className="font-display text-xs font-bold">
                    Overwrite local vault with backup?
                  </div>
                  <p
                    className="tabular-nums mt-1 text-[11px] leading-relaxed"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <strong style={{ color: 'var(--text)' }}>
                      {pendingImport.summary.logsCount}{' '}
                      {pendingImport.summary.logsCount === 1 ? 'scan' : 'scans'}
                    </strong>
                    {' · '}
                    <strong style={{ color: 'var(--text)' }}>
                      {pendingImport.summary.customBarcodesCount} custom{' '}
                      {pendingImport.summary.customBarcodesCount === 1 ? 'barcode' : 'barcodes'}
                    </strong>
                    {formattedPendingDate ? ` · Exported ${formattedPendingDate}` : ''}
                  </p>
                  <p
                    className="mt-0.5 truncate font-mono text-[10px]"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {pendingImport.fileName}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    maybeTick();
                    setPendingImport(null);
                  }}
                  className="pressable flex min-h-[44px] items-center justify-center rounded-xl border font-display text-xs font-bold"
                  style={{ borderColor: 'var(--border)' }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={importing}
                  onClick={() => void handleConfirmImport()}
                  className="pressable flex min-h-[44px] items-center justify-center rounded-xl font-display text-xs font-bold disabled:opacity-60"
                  style={{ background: 'var(--accent)', color: 'var(--on-accent)' }}
                >
                  {importing ? 'Restoring…' : 'Confirm Restore'}
                </button>
              </div>
            </div>
          )}

          {backupStatus && (
            <p
              className="font-mono text-[11px]"
              style={{
                color: backupStatus.tone === 'error' ? 'var(--danger)' : 'var(--accent)'
              }}
            >
              {backupStatus.text}
            </p>
          )}
        </div>
      </section>

      {/* 7. ABOUT FOOTER */}
      <section className="space-y-2">
        <SectionLabel>About</SectionLabel>
        <div className="glass-panel rounded-3xl p-4">
          <div className="flex items-center justify-between gap-2 pb-2.5">
            <div className="flex items-center gap-2 font-display text-sm font-bold">
              <Info className="h-4 w-4" style={{ color: 'var(--accent)' }} />
              <span>VoltVault</span>
            </div>
            <span
              className="tabular-nums rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold"
              style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
            >
              v1.0.0
            </span>
          </div>

          <div
            className="grid grid-cols-2 gap-2 border-t pt-2.5"
            style={{ borderColor: 'var(--border)' }}
          >
            <div>
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Total Scans
              </div>
              <div className="tabular-nums mt-0.5 font-mono text-sm font-bold">
                {resolvedTotalScans.toLocaleString()}
              </div>
            </div>
            <div>
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Local Storage
              </div>
              <div className="tabular-nums mt-0.5 font-mono text-sm font-bold">
                {formatBytes(storageBytes)}
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
