/** iOS 13+ requires DeviceOrientationEvent.requestPermission() from a user gesture. */
type DOEWithPerm = typeof DeviceOrientationEvent & {
  requestPermission?: () => Promise<'granted' | 'denied'>;
};

type State = 'unknown' | 'granted' | 'denied';
let state: State = 'unknown';
const listeners = new Set<() => void>();

function ctor(): DOEWithPerm | null {
  if (typeof window === 'undefined' || typeof DeviceOrientationEvent === 'undefined') return null;
  return DeviceOrientationEvent as DOEWithPerm;
}

export function gyroNeedsPermission(): boolean {
  return typeof ctor()?.requestPermission === 'function';
}

/** True when deviceorientation listeners may be attached now. */
export function gyroAllowed(): boolean {
  if (!ctor()) return false;
  if (!gyroNeedsPermission()) return true;
  return state === 'granted';
}

export function subscribeGyro(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

/** Call synchronously from a tap/click/touchend handler. Falls back silently if denied. */
export function requestGyroPermission(): void {
  const c = ctor();
  if (!c || typeof c.requestPermission !== 'function' || state !== 'unknown') return;
  state = 'denied'; // prevent re-entrancy; replaced on resolve
  let pending: Promise<'granted' | 'denied'>;
  try {
    pending = c.requestPermission();
  } catch {
    return;
  }
  pending
    .then((r) => {
      state = r === 'granted' ? 'granted' : 'denied';
    })
    .catch(() => {
      state = 'unknown'; // not from a valid gesture; allow retry
    })
    .finally(() => listeners.forEach((l) => l()));
}
