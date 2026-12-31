# 006 — Cancel pending toast timer on rapid consecutive logs

- **Status**: TODO
- **Commit**: no-git-repo (2026-12-29)
- **Severity**: MEDIUM
- **Category**: Interruptibility
- **Estimated scope**: 1 file, ~10 lines changed

## Problem

`showToast` in `src/App.tsx:96-99` schedules `setTimeout(() => setToast(null), 2200)` without clearing any previous timer. Logging two Monster cans within 2.2 seconds causes the first timer to fire early and dismiss the second toast mid-flight.

```tsx
// src/App.tsx:96-99 — current
const showToast = (msg: string) => {
  setToast(msg);
  setTimeout(() => setToast(null), 2200);
};
```

## Target

Store the timeout handle in a `useRef<number | null>(null)`, cancel it before scheduling a new toast, and clean it up on unmount:

```tsx
// target
const toastTimerRef = useRef<number | null>(null);

useEffect(() => {
  return () => {
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
  };
}, []);

const showToast = (msg: string) => {
  if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
  setToast(msg);
  toastTimerRef.current = window.setTimeout(() => {
    setToast(null);
    toastTimerRef.current = null;
  }, 2200);
};
```

## Repo conventions to follow

- React hooks are imported at the top of `src/App.tsx:1`.

## Steps

1. Add `useRef` to the React import in `src/App.tsx:1`.
2. Add `toastTimerRef` and the cleanup `useEffect` in `App`.
3. Replace `showToast` at `src/App.tsx:96-99` with the target implementation.

## Boundaries

- Do NOT change the toast markup, positioning, or Framer Motion enter/exit transition.
- Do NOT touch any other files.

## Verification

- **Mechanical**: Run `npm run build` — must exit `0`.
- **Feel check**: Tap **Log** on a can, wait 1.5 seconds, then tap **Log** again:
  - Confirm the second toast stays visible for the full 2.2 seconds instead of vanishing after 0.7 seconds.
- **Done when**: Rapid toasts never truncate early and `npm run build` passes.
