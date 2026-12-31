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
