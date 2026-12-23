export const HOLD_MS = 3000;

/** How far the hold is, from 0 to 1. */
export function holdProgress(pressedAt: number | null, now: number): number {
  if (pressedAt === null) return 0;
  return Math.min(1, Math.max(0, (now - pressedAt) / HOLD_MS));
}
