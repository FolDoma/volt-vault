import React, { useEffect, useMemo, useState } from 'react';
import { Moon, Zap } from 'lucide-react';
import type { ConsumptionLog } from '../types/drink';
import {
  SLEEP_SAFE_THRESHOLD_MG,
  computeActiveCaffeineCurve
} from '../utils/caffeineCurve';

interface ActiveCaffeineCardProps {
  logs: ConsumptionLog[];
  dailyLimitMg: number;
}

/**
 * Apple Health–style Active Caffeine Half-Life Curve:
 * - Evaluates C(t) across [-4h, +12h] using a 5h half-life + ~30m smooth absorption ramp
 * - Solid past curve, subtle dashed forecast curve, 50 mg Sleep-Safe threshold line, glowing "Now" dot
 * - Re-ticks once per minute while mounted so active mg stays live without burning CPU
 */
export const ActiveCaffeineCard: React.FC<ActiveCaffeineCardProps> = ({
  logs,
  dailyLimitMg
}) => {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const summary = useMemo(() => computeActiveCaffeineCurve(logs, nowMs), [logs, nowMs]);

  // SVG coordinate space (300 x 116)
  const W = 300;
  const H = 116;
  const padX = 8;
  const padTop = 14;
  const padBottom = 22;
  const plotW = W - padX * 2;
  const plotH = H - padTop - padBottom;

  const minH = -4;
  const maxH = 12;
  const maxY = Math.max(summary.peakMg * 1.15, SLEEP_SAFE_THRESHOLD_MG * 2, 120);

  const toX = (offsetH: number) => padX + ((offsetH - minH) / (maxH - minH)) * plotW;
  const toY = (mg: number) => padTop + (1 - Math.min(mg, maxY) / maxY) * plotH;

  const nowIdx = summary.points.findIndex((p) => p.offsetHours === 0);
  const pastPoints = summary.points.slice(0, nowIdx + 1);
  const futurePoints = summary.points.slice(nowIdx);

  const buildLine = (pts: typeof summary.points) =>
    pts
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${toX(p.offsetHours).toFixed(1)} ${toY(p.mg).toFixed(1)}`)
      .join(' ');

  const pastPath = buildLine(pastPoints);
  const futurePath = buildLine(futurePoints);
  const fullLine = buildLine(summary.points);
  const baselineY = (padTop + plotH).toFixed(1);
  const areaPath = `${fullLine} L ${toX(maxH).toFixed(1)} ${baselineY} L ${toX(minH).toFixed(1)} ${baselineY} Z`;

  const nowX = toX(0);
  const nowY = toY(summary.nowMg);
  const sleepY = toY(SLEEP_SAFE_THRESHOLD_MG);

  const ratio = summary.nowMg / Math.max(dailyLimitMg, 1);
  const strokeColor =
    ratio >= 0.75 ? 'var(--danger)' : ratio >= 0.45 ? 'var(--warn)' : 'var(--accent)';

  return (
    <section className="glass-panel rounded-[26px] p-5">
      {/* Header: Active mg + Sleep-Safe Pill */}
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-1.5 text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
            <Zap className="h-3.5 w-3.5" style={{ color: strokeColor }} />
            <span>Active caffeine</span>
          </div>
          <div className="tabular-nums mt-0.5 flex items-baseline gap-1.5">
            <strong className="display-heading text-2xl font-bold leading-none">
              {summary.nowMg}
            </strong>
            <span className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
              mg in system
            </span>
          </div>
        </div>

        <div
          className="glass-panel-strong tabular-nums inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold"
          style={{
            color: summary.isSleepSafeNow ? 'var(--accent)' : 'var(--text)'
          }}
        >
          <Moon className="h-3.5 w-3.5 shrink-0 opacity-80" />
          <span>
            {summary.isSleepSafeNow ? 'Sleep-Safe Now' : `Sleep-Safe ${summary.sleepSafeLabel}`}
          </span>
        </div>
      </div>

      {/* Minimalist SVG Area Curve (-4h to +12h) */}
      <div className="relative w-full">
        <svg viewBox={`0 0 ${W} ${H}`} className="h-[116px] w-full overflow-visible">
          <defs>
            <linearGradient id="vv-caff-area" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={strokeColor} stopOpacity="0.28" />
              <stop offset="100%" stopColor={strokeColor} stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {/* 50 mg Sleep-Safe Threshold Line */}
          <line
            x1={padX}
            x2={W - padX}
            y1={sleepY}
            y2={sleepY}
            stroke="var(--text-muted)"
            strokeOpacity="0.28"
            strokeWidth="1"
            strokeDasharray="3 4"
          />
          <text
            x={W - padX}
            y={sleepY - 4}
            textAnchor="end"
            fill="var(--text-muted)"
            fontSize="8.5"
            fontFamily="ui-monospace, SFMono-Regular, monospace"
            opacity="0.7"
          >
            50 mg sleep-safe
          </text>

          {/* Vertical "Now" Guide */}
          <line
            x1={nowX}
            x2={nowX}
            y1={padTop}
            y2={padTop + plotH}
            stroke="var(--border-highlight)"
            strokeWidth="1"
            strokeDasharray="2 3"
          />

          {/* Soft Area Fill */}
          <path d={areaPath} fill="url(#vv-caff-area)" />

          {/* Past Curve (Solid) */}
          <path
            d={pastPath}
            fill="none"
            stroke={strokeColor}
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Projected 12h Decay Curve (Dashed) */}
          <path
            d={futurePath}
            fill="none"
            stroke={strokeColor}
            strokeOpacity="0.65"
            strokeWidth="1.9"
            strokeDasharray="4 4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Glowing "Now" Dot */}
          <circle cx={nowX} cy={nowY} r="7.5" fill={strokeColor} opacity="0.22" />
          <circle cx={nowX} cy={nowY} r="3.8" fill={strokeColor} stroke="var(--bg)" strokeWidth="1.5" />

          {/* X-Axis Labels */}
          {[
            { h: -4, label: '-4h' },
            { h: 0, label: 'Now' },
            { h: 4, label: '+4h' },
            { h: 8, label: '+8h' },
            { h: 12, label: '+12h' }
          ].map((tick) => (
            <text
              key={tick.h}
              x={toX(tick.h)}
              y={H - 4}
              textAnchor={tick.h === -4 ? 'start' : tick.h === 12 ? 'end' : 'middle'}
              fill={tick.h === 0 ? 'var(--text)' : 'var(--text-muted)'}
              fontWeight={tick.h === 0 ? '700' : '500'}
              fontSize="9"
              fontFamily="ui-monospace, SFMono-Regular, monospace"
            >
              {tick.label}
            </text>
          ))}
        </svg>
      </div>
    </section>
  );
};
