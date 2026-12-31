import { useEffect } from 'react';

type BackHandler = () => boolean;

const handlers: BackHandler[] = [];

/**
 * Registers a LIFO Android hardware/edge back-navigation handler.
 * Return `true` if the handler consumed the back press (e.g., closed a modal/sheet).
 */
export function pushBackHandler(handler: BackHandler): () => void {
  handlers.push(handler);
  return () => {
    const idx = handlers.lastIndexOf(handler);
    if (idx !== -1) handlers.splice(idx, 1);
  };
}

export function dispatchBackHandlers(): boolean {
  for (let i = handlers.length - 1; i >= 0; i--) {
    if (handlers[i]()) return true;
  }
  return false;
}

export function useBackHandler(active: boolean, onBack: () => void): void {
  useEffect(() => {
    if (!active) return;
    return pushBackHandler(() => {
      onBack();
      return true;
    });
  }, [active, onBack]);
}
