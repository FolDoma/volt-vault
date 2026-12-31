const decodedUrls = new Set<string>();
const pendingQueue: string[] = [];
let flushScheduled = false;

const BATCH_SIZE = 4;

type IdleDeadlineLike = { timeRemaining: () => number };
type RequestIdleFn = (cb: (deadline: IdleDeadlineLike) => void, opts?: { timeout: number }) => number;

function scheduleIdle(cb: () => void): void {
  if (typeof window === 'undefined') return;
  const ric = (window as unknown as { requestIdleCallback?: RequestIdleFn }).requestIdleCallback;
  if (typeof ric === 'function') {
    ric(() => cb(), { timeout: 300 });
  } else {
    window.setTimeout(cb, 48);
  }
}

function flushNextBatch(): void {
  flushScheduled = false;
  if (pendingQueue.length === 0 || typeof Image === 'undefined') return;

  const batch = pendingQueue.splice(0, BATCH_SIZE);
  for (const url of batch) {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    if (typeof img.decode === 'function') {
      void img.decode().catch(() => {});
    }
  }

  if (pendingQueue.length > 0 && !flushScheduled) {
    flushScheduled = true;
    scheduleIdle(flushNextBatch);
  }
}

/**
 * Deduplicates and asynchronously pre-decodes can PNG URLs in small idle batches
 * so visible and adjacent cans never pop in or flicker during fast scrolling or Inspect opens.
 */
export function preDecodeCanImages(urls: string[]): void {
  if (typeof window === 'undefined' || urls.length === 0) return;

  let added = false;
  for (const raw of urls) {
    if (!raw || decodedUrls.has(raw)) continue;
    decodedUrls.add(raw);
    pendingQueue.push(raw);
    added = true;
  }

  if (added && !flushScheduled) {
    flushScheduled = true;
    scheduleIdle(flushNextBatch);
  }
}
