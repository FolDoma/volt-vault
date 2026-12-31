# 001 — Remove backdrop-blur from full-screen sheet dimming scrims

- **Status**: TODO
- **Commit**: no-git-repo (2026-12-29)
- **Severity**: HIGH
- **Category**: Performance
- **Estimated scope**: 3 files, 3 lines changed

## Problem

All three bottom-sheet overlays (`CanDetailSheet`, Calendar Day Sheet, and Themes Sheet) apply `backdrop-blur-md` to their full-screen animated dimming scrim while a second `backdrop-filter: blur(28px)` frosted sheet slides and drags directly on top of them. On Android WebView / Chrome, animating opacity on a full-screen `backdrop-filter` layer while dragging another blurred layer over it forces full-viewport blur recomposition every frame and drops 60/120fps sheet gestures.

```tsx
// src/components/CanDetailSheet.tsx:91 — current
className="absolute inset-0 bg-black/70 backdrop-blur-md"

// src/screens/CalendarScreen.tsx:238 — current
className="absolute inset-0 bg-black/65 backdrop-blur-md"

// src/App.tsx:250 — current
className="absolute inset-0 bg-black/70 backdrop-blur-md"
```

## Target

Keep the full-screen dimming scrims as pure GPU-composited opacity layers (`bg-black/70` / `bg-black/65`) without `backdrop-blur-md`. The frosted `.glass-panel-strong` sheet itself retains its `backdrop-filter: blur(28px) saturate(190%)` material.

```tsx
// target (CanDetailSheet.tsx & App.tsx)
className="absolute inset-0 bg-black/70"

// target (CalendarScreen.tsx)
className="absolute inset-0 bg-black/65"
```

## Repo conventions to follow

- Frosted glass blur lives on floating surfaces via `.glass-panel` and `.glass-panel-strong` in `src/index.css:213-227`.
- Dimming scrims animate `opacity` only with `transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}` (e.g., `src/App.tsx:248`).

## Steps

1. In `src/components/CanDetailSheet.tsx:91`, remove `backdrop-blur-md` from the backdrop `motion.div` `className`, leaving `className="absolute inset-0 bg-black/70"`.
2. In `src/screens/CalendarScreen.tsx:238`, remove `backdrop-blur-md` from the day-sheet backdrop `motion.div` `className`, leaving `className="absolute inset-0 bg-black/65"`.
3. In `src/App.tsx:250`, remove `backdrop-blur-md` from the themes-sheet backdrop `motion.div` `className`, leaving `className="absolute inset-0 bg-black/70"`.

## Boundaries

- Do NOT remove `backdrop-filter` from `.glass-panel` or `.glass-panel-strong` in `src/index.css`.
- Do NOT touch `ScannerScreen.tsx` (its unlock modal is rare/non-dragged).
- Do NOT change any spring configs, opacity transforms, or markup structure.
- If a line doesn't match the excerpt above, STOP and report instead of improvising.

## Verification

- **Mechanical**: Run `npm run build` — must exit `0` with zero TypeScript or Vite errors.
- **Feel check**: Open the app on an Android phone (or Chrome DevTools with 4× CPU throttle):
  - Drag `CanDetailSheet` and the Calendar Day Sheet up and down continuously and confirm 60/120fps tracking with no stutter.
  - Confirm the dimming scrim fades cleanly with drag progress (`useTransform`) while the sheet's frosted top edge remains translucent.
- **Done when**: `npm run build` passes and none of the 3 sheet scrims contain `backdrop-blur-md`.
