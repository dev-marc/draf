import { isUsable } from './distance';
import type { ControllerView } from './controller';

export type GpsStatus = 'searching' | 'weak' | 'ok';

const SEARCHING_AFTER_MS = 10_000;

export function gpsStatus({ state, found, gpsError, lastFixAt }: ControllerView, now: number): GpsStatus {
  const lastFix = state.phase === 'idle' ? found : state.lastFix;
  if (gpsError || !lastFix || lastFixAt === null || now - lastFixAt > SEARCHING_AFTER_MS) {
    return 'searching';
  }
  return isUsable(lastFix) ? 'ok' : 'weak';
}
