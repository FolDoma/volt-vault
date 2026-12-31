# 004 — Animate 7-day Stats bars with GPU scaleY instead of height

- **Status**: TODO
- **Commit**: no-git-repo (2026-12-29)
- **Severity**: HIGH
- **Category**: Performance
- **Estimated scope**: 1 file, 6 lines changed

## Problem

The 7-day caffeine bar chart in `src/screens/StatsScreen.tsx:287-297` animates `height: `${hPct}%`` via Framer Motion. Animating `height` triggers browser layout, paint, and composite on every frame across all 7 bars whenever the Stats tab updates or data changes.

```tsx
// src/screens/StatsScreen.tsx:287-299 — current
<motion.div
  initial={false}
  animate={{ height: `${hPct}%` }}
  transition={{ duration: 0.35, ease: [0.23, 1, 0.32, 1] }}
  className="w-full rounded-full"
  style={{
    background: over
      ? 'var(--danger)'
      : day.caff > 0
        ? 'var(--accent)'
        : 'transparent'
  }}
/>
```

## Target

Keep each bar at `h-full` with `origin-bottom` and animate GPU-composited `scaleY` over `240ms` using the repo's `--ease-out` curve `[0.23, 1, 0.32, 1]`:

```tsx
// target
<motion.div
  initial={false}
  animate={{ scaleY: hPct / 100 }}
  transition={{ duration: 0.24, ease: [0.23, 1, 0.32, 1] }}
  className="h-full w-full origin-bottom rounded-full"
  style={{
    background: over
      ? 'var(--danger)'
      : day.caff > 0
        ? 'var(--accent)'
        : 'transparent'
  }}
/>
```

## Repo conventions to follow

- UI transitions stay under `300ms` with `[0.23, 1, 0.32, 1]` (`src/components/NativeTabBar.tsx:56`).

## Steps

1. In `src/screens/StatsScreen.tsx:287-299`, change `animate={{ height: `${hPct}%` }}` to `animate={{ scaleY: hPct / 100 }}`, update `duration: 0.35` to `duration: 0.24`, and add `h-full origin-bottom` to `className`.

## Boundaries

- Do NOT change the daily limit dashed line positioning or bar colors.
- Do NOT touch any other charts or screens.

## Verification

- **Mechanical**: Run `npm run build` — must exit `0`.
- **Feel check**: Switch `?data=worst` ↔ `?data=real` on the Stats tab while watching Chrome DevTools Performance / Layout Shift:
  - Confirm zero layout recalculations during bar animation.
  - Confirm bars scale cleanly upward from the bottom baseline and match the `400 mg` limit line accurately.
- **Done when**: `StatsScreen.tsx` no longer animates `height` and `npm run build` passes.
