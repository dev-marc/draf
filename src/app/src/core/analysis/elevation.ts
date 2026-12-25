const SMOOTHING_HALF_WINDOW_S = 7;
const HYSTERESIS_M = 2;

/**
 * Returns per point a filtered elevation: it only changes during climbs and descents of at least the
 * hysteresis, so the sum of its rises is the gain and the sum of its falls the loss. Points without
 * elevation stay null. Returns all nulls if fewer than two points have elevation.
 */
export function filterElevation(t: number[], ele: (number | null)[]): (number | null)[] {
  const result: (number | null)[] = ele.map(() => null);
  const known = ele.flatMap((value, index) => (value === null ? [] : [{ index, value, t: t[index]! }]));
  if (known.length < 2) return result;
  const filtered = applyHysteresis(smooth(known.map((k) => k.t), known.map((k) => k.value)));
  known.forEach(({ index }, k) => {
    result[index] = filtered[k]!;
  });
  return result;
}

/** Centred moving average. The window shrinks symmetrically at the ends, keeping ramps exact. */
function smooth(t: number[], ele: number[]): number[] {
  const sum = [0];
  for (const value of ele) sum.push(sum.at(-1)! + value);

  let lo = 0;
  let hi = 0;
  return ele.map((_, i) => {
    while (t[i]! - t[lo]! > SMOOTHING_HALF_WINDOW_S) lo++;
    while (hi + 1 < ele.length && t[hi + 1]! - t[i]! <= SMOOTHING_HALF_WINDOW_S) hi++;
    const half = Math.min(i - lo, hi - i);
    return (sum[i + half + 1]! - sum[i - half]!) / (2 * half + 1);
  });
}

function applyHysteresis(e: number[]): number[] {
  let level = e[0]!;
  const result = [level];
  let anchor = 0;
  let extreme = 0;
  let min = 0;
  let max = 0;
  let direction = 0;

  /** Follows the signal monotonically from anchor to extreme. */
  function commit(): void {
    for (let i = anchor + 1; i <= extreme; i++) {
      level = direction > 0 ? Math.max(level, e[i]!) : Math.min(level, e[i]!);
      result[i] = level;
    }
  }

  function flat(from: number, to: number): void {
    for (let i = from; i <= to; i++) result[i] = level;
  }

  for (let i = 1; i < e.length; i++) {
    const value = e[i]!;
    if (direction === 0) {
      if (value < e[min]!) min = i;
      if (value > e[max]!) max = i;
      const isUp = value - e[min]! >= HYSTERESIS_M;
      if (!isUp && e[max]! - value < HYSTERESIS_M) continue;
      direction = isUp ? 1 : -1;
      anchor = isUp ? min : max;
      extreme = i;
      level = e[anchor]!;
      flat(0, anchor);
    } else if (direction * (value - e[extreme]!) > 0) {
      extreme = i;
    } else if (direction * (e[extreme]! - value) >= HYSTERESIS_M) {
      commit();
      anchor = extreme;
      extreme = i;
      direction = -direction;
    }
  }

  if (direction === 0) {
    flat(0, e.length - 1);
  } else {
    commit();
    flat(extreme + 1, e.length - 1);
  }
  return result;
}
