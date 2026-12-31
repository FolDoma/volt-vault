# 008 — Consolidate shared easing tokens and remove dead scanLaser keyframes

- **Status**: TODO
- **Commit**: no-git-repo (2026-12-29)
- **Severity**: LOW
- **Category**: Cohesion & Tokens
- **Estimated scope**: 9 files, mechanical cleanup

## Problem

1. `src/index.css:248-260` still contains unused `@keyframes scanLaser` and `.animate-scan-laser` (plus its `@media (prefers-reduced-motion: reduce)` rule at line 266) left over after the sci-fi scanner laser was removed.
2. The exact UI ease-out tuple `[0.23, 1, 0.32, 1]` and critically damped spring `{ type: 'spring', bounce: 0, duration: 0.34 }` are hand-typed inline across 7 TSX components (`App.tsx`, `CanDetailSheet.tsx`, `NativeTabBar.tsx`, `DieCutSticker.tsx`, `ScannerScreen.tsx`, `StatsScreen.tsx`, `CalendarScreen.tsx`), risking drift when curves are tuned.

```css
/* src/index.css:248-268 — current */
@keyframes scanLaser {
  0%,
  100% {
    transform: translateY(10px);
  }
  50% {
    transform: translateY(128px);
  }
}

.animate-scan-laser {
  animation: scanLaser 2s linear infinite;
}
```

## Target

1. Delete `@keyframes scanLaser`, `.animate-scan-laser`, and its reduced-motion selector from `src/index.css`.
2. Create `src/utils/motion.ts` exporting the codebase's exact Framer Motion tokens (matching `src/index.css`'s `--ease-out`):

```ts
// src/utils/motion.ts — target
export const EASE_OUT: [number, number, number, number] = [0.23, 1, 0.32, 1];

export const SPRING_SHEET = {
  type: 'spring' as const,
  bounce: 0,
  duration: 0.34
};

export const SPRING_SNAP_BACK = {
  type: 'spring' as const,
  bounce: 0.16,
  duration: 0.42
};
```

3. Import `EASE_OUT` (and `SPRING_SHEET` / `SPRING_SNAP_BACK` where identical) in `App.tsx`, `CanDetailSheet.tsx`, `NativeTabBar.tsx`, `DieCutSticker.tsx`, `ScannerScreen.tsx`, `StatsScreen.tsx`, and `CalendarScreen.tsx`.

## Repo conventions to follow

- Shared UI helpers live under `src/utils/` (e.g., `src/utils/themeTokens.ts`, `src/utils/progression.ts`).
- CSS easing tokens remain in `src/index.css:25-27` (`--ease-out: cubic-bezier(0.23, 1, 0.32, 1)`).

## Steps

1. Delete `@keyframes scanLaser`, `.animate-scan-laser`, and the `.animate-scan-laser` block inside `@media (prefers-reduced-motion: reduce)` from `src/index.css`.
2. Create `src/utils/motion.ts` with the exact exports in Target.
3. Replace inline `[0.23, 1, 0.32, 1]` tuples in `App.tsx`, `CanDetailSheet.tsx`, `NativeTabBar.tsx`, `DieCutSticker.tsx`, `ScannerScreen.tsx`, `StatsScreen.tsx`, and `CalendarScreen.tsx` with `EASE_OUT` imported from `../utils/motion` (or `./utils/motion` in `App.tsx`).

## Boundaries

- Do NOT change any numeric easing values or durations — this is a pure token consolidation & dead-code removal.
- Do NOT touch `src/components/reactbits/` files.

## Verification

- **Mechanical**: Run `npm run build` — must exit `0`; run `grep -rn "scanLaser" src/` — must return 0 matches.
- **Feel check**: Spot-check tab switching, sheet open/close, and unlock reveal to confirm identical timing with zero visual regressions.
- **Done when**: Zero `scanLaser` references remain, `src/utils/motion.ts` is the single JS source of truth for `EASE_OUT`, and `npm run build` passes.
