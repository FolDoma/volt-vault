import React, { Suspense, lazy, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, Flame, Plus, X } from 'lucide-react';
import type { ConsumptionLog, DrinkCatalogItem, UserSettings } from '../types/drink';
import { getLocalDateKey } from '../db/vaultDb';
import { getBrandMeta } from '../data/brands';
import { computeStreak } from '../utils/progression';
import { EASE_OUT } from '../utils/motion';
import { BottomSheet } from '../components/BottomSheet';
import { SwipeRow } from '../components/micro/SwipeRow';

const DrinkPickerSheet = lazy(() =>
  import('../components/DrinkPickerSheet').then((m) => ({ default: m.DrinkPickerSheet }))
);

interface CalendarScreenProps {
  logs: ConsumptionLog[];
  catalog: DrinkCatalogItem[];
  settings: UserSettings;
  onOpenDetail: (drinkId: string) => void;
  onDeleteLog: (entry: ConsumptionLog) => void;
  onBackdateLog: (drink: DrinkCatalogItem, dateKey: string) => void;
}

interface TodayScanRowProps {
  entry: ConsumptionLog;
  drink: DrinkCatalogItem | undefined;
  onOpen: () => void;
  onDelete: () => void;
}

const TodayScanRow: React.FC<TodayScanRowProps> = ({ entry, drink, onOpen, onDelete }) => {
  const time = new Date(entry.timestamp).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit'
  });

  return (
    <SwipeRow
      onDelete={onDelete}
      deleteLabel={`Delete ${drink?.name ?? entry.drinkId} scan`}
    >
      {({ swipedOpen, closeRow }) => (
        <button
          type="button"
          onClick={() => {
            if (swipedOpen) {
              closeRow();
              return;
            }
            navigator.vibrate?.(6);
            onOpen();
          }}
          className="flex min-w-0 flex-1 items-center gap-3 text-left"
        >
          {drink && (
            <img
              src={drink.imageUrl}
              alt={drink.name}
              loading="lazy"
              decoding="async"
              className="h-10 w-7 shrink-0 object-contain"
              draggable={false}
            />
          )}
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold">
              {drink?.name ?? entry.drinkId}
            </div>
            <div
              className="tabular-nums text-[11px]"
              style={{ color: 'var(--text-muted)' }}
            >
              {drink ? `${getBrandMeta(drink.brand).shortName} · ` : ''}
              {entry.caffeineMg} mg · {entry.sugarG} g sugar
            </div>
          </div>
          <span
            className="tabular-nums shrink-0 font-mono text-[11px]"
            style={{ color: 'var(--text-muted)' }}
          >
            {time}
          </span>
        </button>
      )}
    </SwipeRow>
  );
};

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

const monthVariants = {
  enter: (dir: number) => ({ opacity: 0, x: dir === 0 ? 0 : dir > 0 ? 22 : -22 }),
  center: { opacity: 1, x: 0 },
  exit: (dir: number) => ({ opacity: 0, x: dir === 0 ? 0 : dir > 0 ? -22 : 22 })
};

function formatDisplayDate(dateKey: string, todayKey: string): string {
  if (dateKey === todayKey) return 'Today';
  const d = new Date(`${dateKey}T12:00:00`);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export const CalendarScreen: React.FC<CalendarScreenProps> = ({
  logs,
  catalog,
  settings,
  onOpenDetail,
  onDeleteLog,
  onBackdateLog
}) => {
  const today = new Date();
  const todayKey = getLocalDateKey(today);
  const [[viewYear, viewMonth, monthDir], setMonthState] = useState<[number, number, number]>([
    today.getFullYear(),
    today.getMonth(),
    0
  ]);
  const [sheetDate, setSheetDate] = useState<string | null>(null);
  const [pickerDate, setPickerDate] = useState<string | null>(null);

  const catalogMap = useMemo(() => {
    const m = new Map<string, DrinkCatalogItem>();
    for (const d of catalog) m.set(d.id, d);
    return m;
  }, [catalog]);

  const byDate = useMemo(() => {
    const map = new Map<string, ConsumptionLog[]>();
    for (const log of logs) {
      const arr = map.get(log.dateKey) ?? [];
      arr.push(log);
      map.set(log.dateKey, arr);
    }
    return map;
  }, [logs]);

  const { currentStreak, longestStreak } = computeStreak(logs);

  const firstDay = new Date(viewYear, viewMonth, 1);
  const startOffset = (firstDay.getDay() + 6) % 7;
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const monthLabel = firstDay.toLocaleString('en-US', { month: 'long', year: 'numeric' });
  const monthKey = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}`;

  // Month summary
  const monthLogs = useMemo(
    () => logs.filter((l) => l.dateKey.startsWith(monthKey)),
    [logs, monthKey]
  );
  const monthCaff = monthLogs.reduce((s, l) => s + l.caffeineMg, 0);

  const shiftMonth = (delta: number) => {
    navigator.vibrate?.(6);
    const d = new Date(viewYear, viewMonth + delta, 1);
    setMonthState([d.getFullYear(), d.getMonth(), delta]);
  };

  const sheetLogs = useMemo(() => {
    if (!sheetDate) return [];
    return [...(byDate.get(sheetDate) ?? [])].sort((a, b) => b.timestamp - a.timestamp);
  }, [sheetDate, byDate]);

  const sheetCaff = sheetLogs.reduce((s, l) => s + l.caffeineMg, 0);
  const sheetSugar = sheetLogs.reduce((s, l) => s + l.sugarG, 0);

  // Persistent Today's Scans (always visible regardless of browsed month/date)
  const todayLogs = useMemo(
    () => [...(byDate.get(todayKey) ?? [])].sort((a, b) => b.timestamp - a.timestamp),
    [byDate, todayKey]
  );
  const todayCaff = todayLogs.reduce((s, l) => s + l.caffeineMg, 0);
  const todaySugar = todayLogs.reduce((s, l) => s + l.sugarG, 0);
  const todayOver = todayCaff > settings.dailyCaffeineLimitMg;
  const todayShortLabel = today.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric'
  });

  return (
    <div className="space-y-4">
      {/* Header */}
      <header className="flex items-end justify-between">
        <div>
          <h1 className="display-heading text-[28px] font-bold">Calendar</h1>
          <p className="tabular-nums mt-0.5 text-xs" style={{ color: 'var(--text-muted)' }}>
            {monthLogs.length} {monthLogs.length === 1 ? 'can' : 'cans'} · {monthCaff.toLocaleString()} mg this month
          </p>
        </div>
        <div className="glass-panel-strong tabular-nums inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold">
          <Flame className="h-3.5 w-3.5 text-amber-400" />
          <span>{currentStreak}d</span>
          <span className="opacity-40">·</span>
          <span style={{ color: 'var(--text-muted)' }}>Best {longestStreak}d</span>
        </div>
      </header>

      {/* Scannable Apple Health Calendar Card */}
      <section className="glass-panel overflow-hidden rounded-[26px] p-4">
        <div className="mb-3 flex items-center justify-between">
          <button
            type="button"
            aria-label="Previous month"
            onClick={() => shiftMonth(-1)}
            className="pressable glass-panel-strong flex h-11 w-11 items-center justify-center rounded-full"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <strong className="display-heading text-base font-bold">{monthLabel}</strong>
          <button
            type="button"
            aria-label="Next month"
            onClick={() => shiftMonth(1)}
            className="pressable glass-panel-strong flex h-11 w-11 items-center justify-center rounded-full"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        {/* Weekday Headers */}
        <div
          className="mb-2 grid grid-cols-7 gap-1 text-center text-[10px] font-semibold"
          style={{ color: 'var(--text-muted)' }}
        >
          {WEEKDAYS.map((w, i) => (
            <span key={`${w}-${i}`}>{w}</span>
          ))}
        </div>

        {/* Direction-Aware Month Grid Transition */}
        <AnimatePresence mode="popLayout" custom={monthDir} initial={false}>
          <motion.div
            key={monthKey}
            custom={monthDir}
            variants={monthVariants}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.2, ease: EASE_OUT }}
            className="grid grid-cols-7 gap-1.5"
          >
            {Array.from({ length: startOffset }).map((_, i) => (
              <div key={`pad-${i}`} />
            ))}

            {Array.from({ length: daysInMonth }, (_, i) => {
              const dayNum = i + 1;
              const dateKey = `${monthKey}-${String(dayNum).padStart(2, '0')}`;
              const dayLogs = byDate.get(dateKey) ?? [];
              const caff = dayLogs.reduce((s, l) => s + l.caffeineMg, 0);
              const over = caff > settings.dailyCaffeineLimitMg;
              const isToday = dateKey === todayKey;

              // Subtle flavor-tinted dots (max 3 dots) for instant at-a-glance scannability
              const dots = dayLogs.slice(0, 3).map((l) =>
                over ? 'var(--danger)' : (catalogMap.get(l.drinkId)?.palette.accent ?? 'var(--accent)')
              );

              return (
                <button
                  key={dateKey}
                  type="button"
                  onClick={() => {
                    navigator.vibrate?.(6);
                    setSheetDate(dateKey);
                  }}
                  className="pressable tabular-nums flex min-h-[46px] flex-col items-center justify-center gap-1 rounded-2xl text-xs font-medium"
                  style={{
                    background: dayLogs.length ? 'var(--glass-strong)' : 'transparent',
                    boxShadow: isToday ? 'inset 0 0 0 1.5px var(--accent)' : undefined,
                    color: dayLogs.length || isToday ? 'var(--text)' : 'var(--text-muted)'
                  }}
                >
                  <span className={isToday ? 'font-bold' : ''}>{dayNum}</span>
                  <span className="flex h-1.5 items-center gap-0.5">
                    {dots.map((color, dIdx) => (
                      <span
                        key={dIdx}
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ background: color }}
                      />
                    ))}
                  </span>
                </button>
              );
            })}
          </motion.div>
        </AnimatePresence>

        {/* Subtle Legend */}
        <div
          className="mt-4 flex items-center justify-between border-t pt-3 text-[11px]"
          style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
        >
          <span>Tap any day for details</span>
          <span className="inline-flex items-center gap-2">
            <span className="inline-flex items-center gap-1">
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: 'var(--accent)' }} />
              Can
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: 'var(--danger)' }} />
              Over limit
            </span>
          </span>
        </div>
      </section>

      {/* Persistent Today's Scans Section (Always visible regardless of browsed month/date) */}
      <section className="glass-panel rounded-[26px] p-4">
        <div className="mb-3 flex items-baseline justify-between gap-2">
          <div className="min-w-0">
            <h2 className="display-heading text-[17px] font-bold">Today&apos;s Scans</h2>
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {todayShortLabel}
            </p>
          </div>

          <div
            className="glass-panel-strong tabular-nums flex shrink-0 items-center gap-2 rounded-full px-3 py-1 text-[11px] font-semibold"
          >
            <span style={{ color: todayOver ? 'var(--danger)' : 'var(--text)' }}>
              {todayCaff.toLocaleString()} mg
            </span>
            <span className="opacity-35">·</span>
            <span style={{ color: 'var(--text-muted)' }}>{todaySugar.toLocaleString()} g</span>
          </div>
        </div>

        {todayLogs.length > 0 ? (
          <div>
            <AnimatePresence initial={false}>
              {todayLogs.map((entry) => {
                const drink = catalogMap.get(entry.drinkId);
                return (
                  <TodayScanRow
                    key={entry.id ?? entry.timestamp}
                    entry={entry}
                    drink={drink}
                    onOpen={() => {
                      if (drink) onOpenDetail(drink.id);
                    }}
                    onDelete={() => onDeleteLog(entry)}
                  />
                );
              })}
            </AnimatePresence>
          </div>
        ) : (
          <div
            className="rounded-2xl border px-4 py-5 text-center"
            style={{ borderColor: 'var(--border)' }}
          >
            <p className="text-sm font-medium">No scans yet today</p>
            <p
              className="tabular-nums mt-0.5 text-[11px]"
              style={{ color: 'var(--text-muted)' }}
            >
              0 mg caffeine · 0 g sugar logged
            </p>
          </div>
        )}
      </section>

      {/* Swipe-Down-Anywhere Day-Detail Sheet */}
      <BottomSheet
        open={Boolean(sheetDate)}
        sheetKey="calendar-day-sheet"
        scrollResetKey={sheetDate}
        maxHeightClass="max-h-[75dvh]"
        onClose={() => setSheetDate(null)}
        header={
          <div className="flex items-center justify-between">
            <div className="tabular-nums font-display text-sm font-bold">
              {sheetDate ? formatDisplayDate(sheetDate, todayKey) : ''}
            </div>
            <button
              type="button"
              aria-label="Close day detail"
              onClick={() => setSheetDate(null)}
              className="pressable flex h-11 w-11 items-center justify-center rounded-full"
              style={{ background: 'var(--track)' }}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        }
      >
        {/* Backdate / Log Drink Action for Past & Current Dates */}
        {sheetDate && sheetDate <= todayKey && (
          <button
            type="button"
            onClick={() => {
              navigator.vibrate?.(6);
              setPickerDate(sheetDate);
            }}
            className="pressable mb-4 flex min-h-[46px] w-full items-center justify-center gap-1.5 rounded-2xl px-4 py-2.5 font-display text-xs font-bold"
            style={{ background: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
          >
            <Plus className="h-4 w-4" />
            <span>Log Drink for {formatDisplayDate(sheetDate, todayKey)}</span>
          </button>
        )}
        {/* Day Telemetry Header */}
        <div className="glass-panel mb-4 grid grid-cols-3 divide-x divide-white/10 rounded-2xl py-3 text-center">
          <div>
            <strong className="tabular-nums display-heading block text-lg font-bold">
              {sheetLogs.length}
            </strong>
            <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>Cans</span>
          </div>
          <div>
            <strong
              className="tabular-nums display-heading block text-lg font-bold"
              style={{ color: sheetCaff > settings.dailyCaffeineLimitMg ? 'var(--danger)' : undefined }}
            >
              {sheetCaff.toLocaleString()} mg
            </strong>
            <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>Caffeine</span>
          </div>
          <div>
            <strong className="tabular-nums display-heading block text-lg font-bold">
              {sheetSugar.toLocaleString()} g
            </strong>
            <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>Sugar</span>
          </div>
        </div>

        {sheetLogs.length ? (
          <div className="space-y-2">
            {sheetLogs.map((entry) => {
              const drink = catalogMap.get(entry.drinkId);
              const time = new Date(entry.timestamp).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit'
              });
              return (
                <button
                  key={entry.id ?? entry.timestamp}
                  type="button"
                  onClick={() => {
                    setSheetDate(null);
                    if (drink) onOpenDetail(drink.id);
                  }}
                  className="pressable glass-panel flex min-h-[54px] w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-left"
                >
                  {drink && (
                    <img
                      src={drink.imageUrl}
                      alt={drink.name}
                      className="h-10 w-7 shrink-0 object-contain"
                      draggable={false}
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold">
                      {drink?.name ?? entry.drinkId}
                    </div>
                    <div className="tabular-nums text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {drink ? `${getBrandMeta(drink.brand).shortName} · ` : ''}
                      {entry.caffeineMg} mg · {entry.sugarG} g sugar
                    </div>
                  </div>
                  <span className="tabular-nums font-mono text-xs" style={{ color: 'var(--text-muted)' }}>
                    {time}
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <p className="py-4 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
            No cans logged on this date.
          </p>
        )}
      </BottomSheet>

      {/* Fast Searchable Drink Picker for Backdating (Code-Split) */}
      {pickerDate && (
        <Suspense fallback={null}>
          <DrinkPickerSheet
            open={Boolean(pickerDate)}
            dateKey={pickerDate}
            dateLabel={formatDisplayDate(pickerDate, todayKey)}
            catalog={catalog}
            onClose={() => setPickerDate(null)}
            onSelectDrink={(drink) => {
              onBackdateLog(drink, pickerDate);
              setPickerDate(null);
            }}
          />
        </Suspense>
      )}
    </div>
  );
};
