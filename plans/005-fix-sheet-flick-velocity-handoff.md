# 005 — Fix sheet flick-dismiss velocity handoff and mastery y-reset

- **Status**: TODO
- **Commit**: no-git-repo (2026-12-29)
- **Severity**: HIGH
- **Category**: Interruptibility
- **Estimated scope**: 1 file, ~18 lines changed

## Problem

Two interruptibility bugs exist in `src/components/CanDetailSheet.tsx`:
1. At `src/components/CanDetailSheet.tsx:131-138`, when a user flicks the sheet down to dismiss, `onDragEnd` calls `animate(y, window.innerHeight, { ..., velocity })` AND immediately calls `onClose()` synchronously. Calling `onClose()` triggers `AnimatePresence`'s `exit={{ y: '100%' }}` with a fixed `duration: 0.34, bounce: 0` spring, overwriting the release velocity and producing a visible velocity seam on fast flicks.
2. At `src/components/CanDetailSheet.tsx:55-60`, the `useEffect` that resets `y.set(0)` depends on `state?.mastery`. Tapping **Log can** inside the sheet when crossing a mastery threshold (e.g., 2→3 cans) re-runs `y.set(0)` unnecessarily.

```tsx
// src/components/CanDetailSheet.tsx:55-60 — current
useEffect(() => {
  if (state) {
    setPreviewTier(state.mastery);
    y.set(0);
  }
}, [state?.drink.id, state?.mastery, y]);

// src/components/CanDetailSheet.tsx:131-138 — current
if (shouldDismiss) {
  animate(y, window.innerHeight, {
    type: 'spring',
    bounce: 0,
    duration: 0.3,
    velocity
  });
  onClose();
}
```

## Target

1. Split `y.set(0)` into its own effect keyed strictly on `state?.drink.id` (so logging a can never resets sheet drag state), while keeping `setPreviewTier` synced when `state?.mastery` upgrades.
2. On flick-dismiss, animate `y` off-screen seeded with `velocity` and invoke `onClose()` in `.then(...)` (while guarding against double-dismiss with a `dismissingRef` and resetting it on open), so the finger's exact release velocity carries the sheet cleanly off the viewport without `AnimatePresence` overwriting it.

```tsx
// target effect split
useEffect(() => {
  if (state?.drink.id) {
    dismissingRef.current = false;
    y.set(0);
  }
}, [state?.drink.id, y]);

useEffect(() => {
  if (state) setPreviewTier(state.mastery);
}, [state?.drink.id, state?.mastery]);

// target flick-dismiss
if (shouldDismiss) {
  if (dismissingRef.current) return;
  dismissingRef.current = true;
  void animate(y, window.innerHeight, {
    type: 'spring',
    bounce: 0,
    duration: 0.28,
    velocity
  }).then(() => onClose());
}
```

## Repo conventions to follow

- Sheet drag tracking uses `useMotionValue(0)` + `animate()` from `framer-motion` (`src/components/CanDetailSheet.tsx:52`).
- Exit animation is faster than entrance (`0.28s` vs `0.34s`).

## Steps

1. In `src/components/CanDetailSheet.tsx`, add `const dismissingRef = useRef(false);` alongside `lastMove`.
2. Split the `useEffect` at lines 55–60 into the two effects shown in Target so `y.set(0)` only runs when `state?.drink.id` changes.
3. In `onDragEnd` (lines 131–138), guard with `dismissingRef.current`, await `animate(y, window.innerHeight, { type: 'spring', bounce: 0, duration: 0.28, velocity }).then(() => onClose())`.
4. Also clear `dismissingRef.current = false` inside `onDrag` if the user catches the sheet mid-exit so interruption stays possible.

## Boundaries

- Do NOT modify `DieCutSticker` or any layout/typography inside `CanDetailSheet.tsx`.
- Do NOT add new dependencies.

## Verification

- **Mechanical**: Run `npm run build` — must exit `0`.
- **Feel check**: On a real Android phone (or Chrome DevTools at 25% animation speed):
  - Flick the sheet down fast and confirm it exits continuously at your finger's velocity with no mid-flight speed cut.
  - Drag down halfway and flick back up to confirm instant cancel and snap-back.
  - Tap **Log can** across a mastery threshold (2→3 cans) and confirm no sheet position jump occurs.
- **Done when**: Flick-dismiss carries release velocity continuously off-screen and `npm run build` passes.
