# 003 — Simplify drop-shadow filters and blur layers on scrolling Grid stickers

- **Status**: TODO
- **Commit**: no-git-repo (2026-12-29)
- **Severity**: HIGH
- **Category**: Performance
- **Estimated scope**: 2 files, ~18 lines changed

## Problem

In the Vault **Grid** view (`size="sm"`), up to 23 Monster cans are rendered inside the main scroll viewport. Every `DieCutSticker` currently applies 3 chained `filter: drop-shadow(...)` passes (`src/components/DieCutSticker.tsx:142-149`), and each unlocked grid cell in `src/screens/HomeScreen.tsx:303-310` also mounts a `blur-2xl` div behind the can. On mobile Android GPUs, chaining multiple `drop-shadow` filters and per-item `blur-2xl` layers forces expensive offscreen rasterization during scroll and causes dropped frames at 60/120Hz.

```tsx
// src/components/DieCutSticker.tsx:142-149 — current
const contourFilter = locked
  ? 'brightness(0.10) contrast(1.25) grayscale(1) drop-shadow(0 0 1px rgba(255,255,255,0.22)) drop-shadow(0 12px 18px rgba(0,0,0,0.6))'
  : mastery === 'gold'
    ? 'sepia(0.28) saturate(1.75) drop-shadow(0 0 1.5px rgba(254,240,138,0.92)) drop-shadow(0 0 1px rgba(254,240,138,0.92)) drop-shadow(0 18px 24px rgba(0,0,0,0.52))'
    : mastery === 'chrome'
      ? 'saturate(0.32) contrast(1.18) drop-shadow(0 0 1.5px rgba(241,245,249,0.92)) drop-shadow(0 0 1px rgba(241,245,249,0.92)) drop-shadow(0 18px 24px rgba(0,0,0,0.52))'
      : 'contrast(1.04) saturate(1.06) drop-shadow(0 0 1.6px rgba(255,255,255,0.88)) drop-shadow(0 0 1px rgba(255,255,255,0.88)) drop-shadow(0 18px 24px rgba(0,0,0,0.52))';
```

```tsx
// src/screens/HomeScreen.tsx:303-311 — current
{item.unlocked && (
  <div
    className="pointer-events-none absolute h-16 w-16 rounded-full blur-2xl transition-opacity duration-300"
    style={{
      background: item.drink.palette.accent,
      opacity: isSel ? 0.38 : 0.16
    }}
  />
)}
```

## Target

Keep the full multi-pass vinyl contour filter on `md` (Flow hero) and `lg` (Sheet inspector) stickers, but use a single lightweight `drop-shadow` on `size="sm"` scrolling Grid stickers, and replace the per-item `blur-2xl` div in Grid with a pure CSS `radial-gradient` (zero `filter: blur()` rasterization):

```tsx
// target in DieCutSticker.tsx for size === 'sm'
const gridFilter = locked
  ? 'brightness(0.11) contrast(1.2) grayscale(1)'
  : mastery === 'gold'
    ? 'sepia(0.28) saturate(1.75) drop-shadow(0 8px 10px rgba(0,0,0,0.45))'
    : mastery === 'chrome'
      ? 'saturate(0.32) contrast(1.18) drop-shadow(0 8px 10px rgba(0,0,0,0.45))'
      : 'drop-shadow(0 8px 10px rgba(0,0,0,0.45))';
```

```tsx
// target in HomeScreen.tsx Grid cell (replaces blur-2xl div)
{item.unlocked && (
  <div
    className="pointer-events-none absolute inset-2 rounded-full"
    style={{
      background: `radial-gradient(circle, color-mix(in srgb, ${item.drink.palette.accent} ${isSel ? '32%' : '14%'}, transparent) 0%, transparent 70%)`
    }}
  />
)}
```

## Repo conventions to follow

- Ambient tints in `src/App.tsx:163-168` already use pure CSS `radial-gradient` with `color-mix(in srgb, ...)` instead of `blur-2xl`.

## Steps

1. In `src/components/DieCutSticker.tsx`, define `gridFilter` as shown in Target and apply `style={{ filter: size === 'sm' ? gridFilter : contourFilter }}` on the `<img>` inside the `size === 'sm' || size === 'md'` branch. Also skip the `mask-image` sheen overlay when `size === 'sm'` (`!imgFailed && !locked && size !== 'sm' && finish !== 'matte'`).
2. In `src/screens/HomeScreen.tsx:303-311`, replace the `blur-2xl` div inside the Grid cell with the `radial-gradient` div from Target.

## Boundaries

- Do NOT modify `size === 'md'` (Cover-Flow) or `size === 'lg'` (Inspector Sheet) contour filters or `mask-image` specular/holo shine.
- Do NOT change Grid column count, spacing, or tap handlers.

## Verification

- **Mechanical**: Run `npm run build` — must exit `0`.
- **Feel check**: Switch Vault to **Grid** view on Android (or DevTools Performance tab with 4× CPU throttle) and fling-scroll rapidly from top to bottom:
  - Confirm frames stay locked at 60/120fps with no scroll hitching.
  - Confirm tapping any can still opens the Sheet with the full die-cut vinyl contour and holographic shine.
- **Done when**: `size === 'sm'` uses at most 1 `drop-shadow` pass, Grid cells contain zero `blur-2xl` elements, and `npm run build` passes.
