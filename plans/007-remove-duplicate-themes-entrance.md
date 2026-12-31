# 007 — Remove duplicate inner entrance animation inside ThemesScreen

- **Status**: TODO
- **Commit**: no-git-repo (2026-12-29)
- **Severity**: MEDIUM
- **Category**: Cohesion
- **Estimated scope**: 1 file, ~6 lines changed

## Problem

`ThemesScreen` is mounted inside the slide-up Themes bottom sheet in `src/App.tsx:251-276`, which already slides up with `{ type: 'spring', bounce: 0, duration: 0.34 }`. Inside `src/screens/ThemesScreen.tsx:55-60`, the root `<motion.div>` runs a second `initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}` entrance, violating the "one entrance per container" rule and making the sheet contents lag behind their container.

```tsx
// src/screens/ThemesScreen.tsx:55-60 — current
return (
  <motion.div
    initial={{ opacity: 0, y: 10 }}
    animate={{ opacity: 1, y: 0 }}
    className="space-y-4 pb-6"
  >
```

## Target

Render a plain static `<div className="space-y-4 pb-6">` inside `ThemesScreen` so the parent sheet carries its content cleanly as one object:

```tsx
// target
return (
  <div className="space-y-4 pb-6">
```

## Repo conventions to follow

- `CalendarScreen` (`src/screens/CalendarScreen.tsx:96`) and `StatsScreen` (`src/screens/StatsScreen.tsx:107`) render plain `<div>` roots so their parent container handles transition motion cleanly.

## Steps

1. In `src/screens/ThemesScreen.tsx:2`, remove the unused `import { motion } from 'framer-motion';`.
2. Replace the root `<motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-4 pb-6">` and its closing `</motion.div>` with `<div className="space-y-4 pb-6">` and `</div>`.

## Boundaries

- Do NOT modify the Themes slide-up sheet in `src/App.tsx`.
- Do NOT change any theme options, slider, or JSON backup logic.

## Verification

- **Mechanical**: Run `npm run build` — must exit `0` with no unused-import errors.
- **Feel check**: Tap the Palette button in the Vault header at 25% animation speed (Chrome DevTools Animations panel):
  - Confirm the sheet and its theme cards arrive together as a single solid surface with zero inner fade/slide lag.
- **Done when**: `ThemesScreen.tsx` has no root entrance animation and `npm run build` passes.
