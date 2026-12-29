import { getRandomValues } from 'expo-crypto';
import type { TrimExtra } from '../core/sharing/trim';
import { store } from './recorder';

/** From 0 up to 1, and not predictable. */
const random = (): number => getRandomValues(new Uint32Array(1))[0]! / 2 ** 32;

/** Chosen once for each run. Throws when it cannot be kept. */
export function trimExtraFor(runId: string): TrimExtra {
  const known = store.trimExtra(runId);
  if (known) return known;
  const extra = { start: random(), finish: random() };
  store.saveTrimExtra(runId, extra);
  return extra;
}
