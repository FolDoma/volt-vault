# 002 — Stop animating borderRadius on root motion.main

- **Status**: TODO
- **Commit**: no-git-repo (2026-12-29)
- **Severity**: HIGH
- **Category**: Performance
- **Estimated scope**: 1 file, 4 lines changed

## Problem

When any bottom sheet opens or closes, `motion.main` in `src/App.tsx:171-175` animates `borderRadius: anySheetOpen ? 24 : 0` alongside `scale: anySheetOpen ? 0.965 : 1`. Animating `borderRadius` on the full-viewport `<main>` container triggers paint and clip-mask recalculation on every animation frame, competing directly with the bottom sheet's spring entrance on Android.

```tsx
// src/App.tsx:170-175 — current
<motion.main
  animate={{
    scale: anySheetOpen ? 0.965 : 1,
    borderRadius: anySheetOpen ? 24 : 0
  }}
  transition={{ type: 'spring', bounce: 0, duration: 0.32 }}
```

## Target

Animate compositor-only `scale` on `motion.main` without animating `borderRadius`:

```tsx
// target
<motion.main
  animate={{
    scale: anySheetOpen ? 0.965 : 1
  }}
  transition={{ type: 'spring', bounce: 0, duration: 0.32 }}
```

## Repo conventions to follow

- Sheet open/close uses critically damped springs (`{ type: 'spring', bounce: 0, duration: 0.32 }`) and compositor-only `transform`/`opacity` (`src/components/CanDetailSheet.tsx:99`).

## Steps

1. In `src/App.tsx:171-174`, delete the `borderRadius: anySheetOpen ? 24 : 0` property from the `animate` prop of `motion.main`.

## Boundaries

- Do NOT change `scale: anySheetOpen ? 0.965 : 1` or the spring transition.
- Do NOT touch any other files or sheet animations.
- If the code at `src/App.tsx:170-175` differs from the excerpt, STOP and report.

## Verification

- **Mechanical**: Run `npm run build` — must exit `0`.
- **Feel check**: Open Chrome DevTools → Rendering → enable **Paint flashing**, then tap any Monster can to open and close `CanDetailSheet`:
  - Confirm `<main>` does not flash green (repaint) on every frame of the sheet open/close transition.
  - Toggle `prefers-reduced-motion` and confirm `<MotionConfig reducedMotion="user">` suppresses the scale cleanly.
- **Done when**: `borderRadius` is no longer animated on `motion.main` and `npm run build` succeeds.
