import { describe, expect, it } from 'vitest';
import { elapsedMs, reduce, type RecorderEvent, type RecorderState } from '../../src/core/recorder';
import type { Fix, RunData } from '../../src/core/types';
import { deepFreeze, fixAt, newRun, runData, T0 } from '../support/fixtures';

type Active = Exclude<RecorderState, { phase: 'idle' }>;
const idle: RecorderState = { phase: 'idle' };

/** Applies events to frozen states, so that a reducer that mutates its input fails. */
const play = (events: RecorderEvent[], from: RecorderState = idle) =>
  events.reduce((s, e) => deepFreeze(reduce(deepFreeze(s), deepFreeze(e))), from);
const active = (s: RecorderState): Active => {
  if (s.phase === 'idle') throw new Error('expected an active run');
  return s;
};

const start: RecorderEvent = { type: 'START', run: newRun() };
const pause = (ms: number): RecorderEvent => ({ type: 'PAUSE', at: T0 + ms });
const resume = (ms: number): RecorderEvent => ({ type: 'RESUME', at: T0 + ms });
const stop = (ms: number): RecorderEvent => ({ type: 'STOP', at: T0 + ms });
const fix = (f: Fix): RecorderEvent => ({ type: 'FIX', fix: f });
const recover = (data: RunData): RecorderEvent => ({ type: 'RECOVER', data });
const run = (...fixes: Fix[]) => active(play([start, ...fixes.map(fix)]));

describe('transitions', () => {
  it('START opens segment 0', () => {
    expect(play([start])).toEqual({
      phase: 'recording', run: newRun(), segments: [{ seq: 0, startedAt: T0, endedAt: null }],
      distanceM: 0, anchor: null, lastFix: null, pointCount: 0, interruptedAt: null,
      live: { track: [], isInterrupted: true, position: null, heading: null, paceSPerKm: null, recent: [] },
    });
  });

  it('PAUSE closes the segment, RESUME opens the next one', () => {
    expect(active(play([start, pause(5000)]))).toMatchObject({
      phase: 'paused', segments: [{ seq: 0, startedAt: T0, endedAt: T0 + 5000 }],
    });
    expect(active(play([start, pause(5000), resume(9000)]))).toMatchObject({
      phase: 'recording',
      segments: [{ seq: 0, endedAt: T0 + 5000 }, { seq: 1, startedAt: T0 + 9000, endedAt: null }],
    });
  });

  it('STOP from paused returns to idle, and a new run starts clean', () => {
    const stopped = play([start, fix(fixAt(0, 0)), fix(fixAt(1000, 5)), pause(5000), stop(9000)]);
    expect(stopped).toEqual(idle);
    const next = newRun({ id: 'run-2', startedAt: T0 + 60_000 });
    expect(play([{ type: 'START', run: next }], stopped)).toMatchObject({
      run: { id: 'run-2' }, distanceM: 0, pointCount: 0, lastFix: null, anchor: null,
    });
  });
});

describe('ignored combinations return the same state', () => {
  const recording = play([start, fix(fixAt(1000, 0))]);
  const paused = play([pause(5000)], recording);
  const other = runData('recording', [{ startedAt: T0, endedAt: null, fixes: [] }], { id: 'other' });
  const secondStart: RecorderEvent = { type: 'START', run: newRun({ id: 'other' }) };

  it.each<[string, RecorderState, RecorderEvent]>([
    ['idle + FIX', idle, fix(fixAt(6000, 9))],
    ['idle + PAUSE', idle, pause(6000)],
    ['idle + RESUME', idle, resume(6000)],
    ['idle + STOP', idle, stop(6000)],
    ['recording + START', recording, secondStart],
    ['recording + RESUME', recording, resume(6000)],
    ['recording + STOP', recording, stop(6000)],
    ['recording + RECOVER', recording, recover(other)],
    ['paused + START', paused, secondStart],
    ['paused + FIX', paused, fix(fixAt(6000, 9))],
    ['paused + PAUSE', paused, pause(6000)],
    ['paused + RECOVER', paused, recover(other)],
  ])('%s', (_, state, event) => expect(reduce(state, event)).toBe(state));
});

describe('elapsed time', () => {
  it('is 0 when idle and runs from the start while recording', () => {
    expect(elapsedMs(idle, T0)).toBe(0);
    expect(elapsedMs(play([start]), T0 + 1234)).toBe(1234);
  });

  it('stands still while paused and continues after resuming', () => {
    const paused = play([start, pause(5000)]);
    expect(elapsedMs(paused, T0 + 5000)).toBe(5000);
    expect(elapsedMs(paused, T0 + 3_600_000)).toBe(5000);
    expect(elapsedMs(play([resume(3_600_000)], paused), T0 + 3_602_000)).toBe(7000);
  });

  it('counts a segment as 0 when the clock went back, without reducing the others', () => {
    expect(elapsedMs(play([start]), T0 - 5000)).toBe(0);
    const s = play([start, pause(5000), resume(9000), pause(2000), resume(10_000)]);
    expect(elapsedMs(s, T0 + 11_000)).toBe(6000);
  });
});

describe('accepted fixes', () => {
  const base = run(fixAt(2000, 0));

  it('ignores the same or an earlier time', () => {
    expect(reduce(base, fix(fixAt(2000, 5)))).toBe(base);
    expect(reduce(base, fix(fixAt(1000, 5)))).toBe(base);
  });

  it('drops one cached position from before the start, but accepts a fix at the start', () => {
    expect(run(fixAt(-1, 0))).toMatchObject({ pointCount: 0, distanceM: 0, anchor: null });
    expect(run(fixAt(0, 0)).pointCount).toBe(1);
    // The cached position must not become the point that distance is measured from.
    expect(run(fixAt(-4000, -20), fixAt(1000, 0), fixAt(2000, 5)).distanceM).toBeCloseTo(5, 1);
    expect(run(fixAt(-4000, -20), fixAt(1000, 0), fixAt(2000, 5)).pointCount).toBe(2);
  });

  it('drops a cached position again after resuming', () => {
    const s = active(play([start, fix(fixAt(1000, 0)), pause(2000), resume(10_000),
      fix(fixAt(5000, 5)), fix(fixAt(11_000, 9))]));
    expect(s).toMatchObject({ pointCount: 2, distanceM: 0 });
  });

  it('ignores the dropped position when it comes a second time', () => {
    expect(run(fixAt(-1000, 0), fixAt(-1000, 0), fixAt(-2000, 0)).pointCount).toBe(0);
  });

  it.each([['5 minutes', 300_000], ['1 hour', 3_600_000]])(
    'loses at most one fix per segment when the phone clock is %s ahead of GPS time', (_, ahead) => {
      const live = (fromS: number, count: number) => Array.from({ length: count }, (_v, i) =>
        fix(fixAt((fromS + i) * 1000 - ahead, (fromS + i) * 3)));
      const first = active(play([start, ...live(1, 60)]));
      expect(first.pointCount).toBe(59);
      expect(first.distanceM).toBeCloseTo(58 * 3, 0);
      const both = active(play([pause(60_000), resume(100_000), ...live(101, 60)], first));
      expect(both.pointCount).toBe(118);
      expect(both.distanceM).toBeCloseTo(2 * 58 * 3, 0);
      expect(elapsedMs(both, T0 + 160_000)).toBe(120_000);
    });

  it.each([
    { lat: NaN }, { lon: NaN }, { lat: Infinity }, { lat: 90.0001 }, { lat: -90.0001 }, { lon: 180.0001 },
    { lon: -180.0001 }, { t: NaN },
  ])('ignores the invalid fix %o', (over) => expect(reduce(base, fix(fixAt(3000, 5, over)))).toBe(base));

  it('keeps an inaccurate fix as the last fix, but does not count it as a point', () => {
    const bad = fixAt(3000, 5, { acc: 31 });
    const s = active(reduce(base, fix(bad)));
    expect(s.lastFix).toEqual(bad);
    expect(s.pointCount).toBe(1);
  });
});

describe('distance', () => {
  const total = (...fixes: Fix[]) => run(...fixes).distanceM;

  it('adds up a straight run', () => {
    const s = run(...Array.from({ length: 101 }, (_, i) => fixAt(i * 1000, i * 3.5)));
    expect(s.distanceM).toBeCloseTo(350, 0);
    expect(s.pointCount).toBe(101);
  });

  it('counts a step of 3 m, not a shorter one', () => {
    expect(total(fixAt(0, 0), fixAt(1000, 2.9))).toBe(0);
    expect(total(fixAt(0, 0), fixAt(1000, 3.1))).toBeCloseTo(3.1, 2);
  });

  it('does not lose slow movement: short steps count once they add up to 3 m', () => {
    expect(total(...Array.from({ length: 101 }, (_, i) => fixAt(i * 1000, i * 1.6)))).toBeCloseTo(160, 0);
  });

  it('does not grow while standing still with jitter', () => {
    expect(total(...Array.from({ length: 600 }, (_, i) => fixAt(i * 1000, i % 2 ? 1.2 : -1.2)))).toBe(0);
  });

  it('allows 10 m/s, not more', () => {
    expect(total(fixAt(0, 0), fixAt(1000, 9.9))).toBeCloseTo(9.9, 2);
    expect(total(fixAt(0, 0), fixAt(1000, 10.1))).toBe(0);
  });

  it('measures speed over the real time between points', () => {
    expect(total(fixAt(0, 0), fixAt(5000, 40))).toBeCloseTo(40, 1);
  });

  it('leaves out a spike and continues from the last good point', () => {
    expect(total(fixAt(0, 0), fixAt(1000, 500), fixAt(2000, 6))).toBeCloseTo(6, 1);
  });

  it('leaves out an inaccurate fix, also as the first one, and counts unknown accuracy', () => {
    expect(total(fixAt(0, 0), fixAt(1000, 8, { acc: 31 }), fixAt(2000, 6))).toBeCloseTo(6, 1);
    expect(total(fixAt(0, 0, { acc: 80 }), fixAt(1000, 5), fixAt(2000, 10))).toBeCloseTo(5, 1);
    expect(total(fixAt(0, 0, { acc: null }), fixAt(1000, 5, { acc: null }))).toBeCloseTo(5, 1);
  });

  it('stands still during a pause and is not measured across it', () => {
    const before = play([start, fix(fixAt(0, 0)), fix(fixAt(1000, 5)), pause(2000)]);
    const after = active(play([fix(fixAt(3000, 10)), resume(60_000), fix(fixAt(61_000, 100))], before));
    expect(after.distanceM).toBe(active(before).distanceM);
    expect(active(reduce(after, fix(fixAt(62_000, 104)))).distanceM).toBeCloseTo(9, 1);
  });
});

describe('a lasting jump', () => {
  type Part = Fix[];
  const LENGTH = 1000_000; // each segment starts this much after the previous one

  /** Plays the segments with a pause between them. After every fix a recovery must give the same totals. */
  function record(...parts: Part[]) {
    let s: RecorderState = idle;
    const stored: { startedAt: number; endedAt: number | null; fixes: Fix[] }[] = [];
    parts.forEach((fixes, i) => {
      const from = i * LENGTH;
      s = play([i ? resume(from) : start], s);
      const segment = { startedAt: T0 + from, endedAt: null as number | null, fixes: [] as Fix[] };
      stored.push(segment);
      for (const f of fixes) {
        const next = { ...f, t: f.t + from };
        s = play([fix(next)], s);
        segment.fixes.push(next);
        const recovered = active(reduce(idle, recover(runData('recording', stored))));
        const { distanceM, pointCount, anchor } = active(s);
        expect(recovered).toMatchObject({ pointCount, anchor });
        expect(recovered.distanceM).toBeCloseTo(distanceM, 9);
      }
      if (i < parts.length - 1) {
        segment.endedAt = T0 + from + LENGTH / 2;
        s = play([pause(from + LENGTH / 2)], s);
      }
    });
    return active(s);
  }
  /** One fix per second at these positions, in metres. A string is an inaccurate fix. */
  const at = (...metres: (number | string)[]): Part =>
    metres.map((m, i) => fixAt(i * 1000, Number(m), typeof m === 'string' ? { acc: 31 } : {}));
  const range = (count: number, metres: (s: number) => number) => at(...Array.from({ length: count }, (_, s) => metres(s)));
  const total = (...metres: (number | string)[]) => record(at(...metres)).distanceM;

  const expectWithin1m = (distance: number, expected: number) => {
    expect(distance).toBeGreaterThanOrEqual(expected - 1);
    expect(distance).toBeLessThanOrEqual(expected + 1);
  };

  it('a wrong first fix does not add distance to a run', () => {
    const s = record(range(601, (t) => (t === 0 ? -300 : t * 3)));
    expectWithin1m(s.distanceM, 1797);
    expect(s.pointCount).toBe(601); // still stored and exported
  });

  it('a lasting jump halfway is not counted', () => {
    expectWithin1m(record(range(601, (t) => t * 3 + (t < 300 ? 0 : 200))).distanceM, 1797);
  });

  it('a wrong first fix followed by standing still adds nothing', () => {
    expect(record(range(600, (t) => (t === 0 ? 300 : 0))).distanceM).toBe(0);
    expect(record(range(600, (t) => (t === 0 ? 300 : t % 2 ? 1.2 : -1.2))).distanceM).toBe(0);
  });

  it('four fixes in a row are not enough', () => {
    expect(total(0, 500, 503, 506, 509)).toBe(0);
    expect(total(0, 500, 503, 506, 509, 15)).toBeCloseTo(15, 1);
  });

  it('the 5th is believed: only the steps after the jump count', () => {
    expect(total(0, 500, 503, 506, 509, 512)).toBeCloseTo(12, 1);
    expect(total(0, 500, 503, 506, 509, 512, 517)).toBeCloseTo(17, 1);
  });

  it('inaccurate fixes in between change nothing, wherever they are', () => {
    expect(total(0, 500, 503, '504', 506, 509, 512)).toBeCloseTo(12, 1);
    expect(total(0, 500, 503, '5000', 506, '0', 509, 512)).toBeCloseTo(12, 1);
    expect(total(0, 500, 503, '504', 506, 509)).toBe(0); // and do not count as one of the 5
  });

  it('fixes that do not fit each other are never believed', () => {
    expect(total(0, 500, 900, 500, 900, 500, 18)).toBeCloseTo(18, 1);
  });

  it('a fix that fits neither starts a new row, of which it is the first', () => {
    expect(total(0, 500, 503, 506, 900, 903, 906, 909, 27)).toBeCloseTo(27, 1);
    expect(total(0, 500, 503, 506, 900, 903, 906, 909, 912)).toBeCloseTo(12, 1);
  });

  it.each([['a counted fix', 12, 12], ['a fix too close to count', 1, 0]])(
    '%s that fits the last counted point clears the row', (_, metres, counted) => {
      expect(total(0, 500, 503, 506, metres, 509, 512, 515, 518)).toBeCloseTo(counted, 1);
      expect(total(0, 500, 503, 506, metres, 509, 512, 515, 518, 27)).toBeCloseTo(27, 1);
    });

  it('fixes less than 3 m apart fit each other; the first one stays the point to measure from', () => {
    expect(total(0, 500, 500.7, 501.4, 502.1, 502.8)).toBe(0);
    expect(total(0, 500, 500.7, 501.4, 502.1, 502.8, 503.5)).toBeCloseTo(3.5, 1);
  });

  it('fixes less than 3 m apart fit each other at any speed', () => {
    const row = [500, 502, 500, 502, 500].map((m, i) => fixAt(1000 + i * 100, m)); // 20 m/s
    expect(record([fixAt(0, 0), ...row, fixAt(2400, 505)]).distanceM).toBeCloseTo(5, 1);
  });

  it('works again for a second jump', () => {
    expect(total(0, 500, 503, 506, 509, 512, 1000, 1003, 1006, 1009, 1012)).toBeCloseTo(24, 1);
  });

  it('a pause in the middle of a row clears it', () => {
    const middle = active(play([start, ...at(0, 500, 503, 506, 509).map(fix)]));
    expect(middle.jump).toMatchObject({ count: 4 });
    expect(active(play([pause(5000), resume(9000)], middle)).jump).toBeUndefined();

    // The second segment has a row of 4 of its own, which fits the row of the first segment.
    expect(record(at(0, 500, 503, 506, 509), at(0, 512, 515, 518, 521, 15)).distanceM).toBeCloseTo(15, 1);
    expect(record(at(0, 500, 503, 506, 509), at(0, 512, 515, 518, 521, 524)).distanceM).toBeCloseTo(12, 1);
  });

  it('is the same live and after a recovery for noisy tracks as well', () => {
    let seed = 7;
    const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    for (let n = 0; n < 20; n++) {
      let offset = 0;
      const part = () => at(...Array.from({ length: 80 }, (_, s) => {
        if (random() < 0.15) offset = Math.floor(random() * 4) * 250;
        const metres = s * 3 + offset + random() * 4;
        return random() < 0.1 ? String(metres) : metres;
      }));
      record(part(), part());
    }
  });
});

describe('RECOVER', () => {
  const first = [fixAt(0, 0), fixAt(1000, 5), fixAt(2000, 9, { acc: 90 })];
  const second = [fixAt(60_000, 300), fixAt(61_000, 304)];

  it('closes an open segment at its last fix and gives the same totals as before the crash', () => {
    const live = active(play([
      start, ...first.map(fix), pause(4000), resume(59_000), ...second.map(fix)]));
    const s = active(play([recover(runData('recording', [
      { startedAt: T0, endedAt: T0 + 4000, fixes: first },
      { startedAt: T0 + 59_000, endedAt: null, fixes: second },
    ]))]));

    expect(s.phase).toBe('paused');
    expect(s.segments).toEqual([
      { seq: 0, startedAt: T0, endedAt: T0 + 4000 },
      { seq: 1, startedAt: T0 + 59_000, endedAt: T0 + 61_000 },
    ]);
    expect(s.run).toEqual(newRun());
    expect(s.distanceM).toBeCloseTo(live.distanceM, 6);
    expect(s.distanceM).toBeCloseTo(9, 1);
    expect(s.pointCount).toBe(4);
    expect(s.interruptedAt).toBe(T0 + 61_000);
    expect(elapsedMs(s, T0 + 9_999_999)).toBe(6000);
  });

  it.each([['5 minutes', 300_000], ['1 hour', 3_600_000]])(
    'closes it at the start plus the time between fixes when the phone clock is %s ahead', (_, ahead) => {
      const fixes = [fixAt(2000 - ahead, 0), fixAt(3000 - ahead, 5), fixAt(62_000 - ahead, 10)];
      const s = active(play([recover(runData('recording', [{ startedAt: T0, endedAt: null, fixes }]))]));
      expect(s.segments[0]!.endedAt).toBe(T0 + 60_000);
      expect(s.interruptedAt).toBe(T0 + 60_000);
      expect(elapsedMs(s, T0 + 999_999)).toBe(60_000);
      expect(s.pointCount).toBe(3);
    });

  it('closes an open segment without fixes at its start', () => {
    const s = active(play([recover(runData('recording', [{ startedAt: T0, endedAt: null, fixes: [] }]))]));
    expect(s.segments).toEqual([{ seq: 0, startedAt: T0, endedAt: T0 }]);
    expect(elapsedMs(s, T0 + 5000)).toBe(0);
  });

  it('leaves a paused run as it is', () => {
    const s = active(play([recover(runData('paused', [{ startedAt: T0, endedAt: T0 + 9000, fixes: first }]))]));
    expect(s.phase).toBe('paused');
    expect(s.segments).toEqual([{ seq: 0, startedAt: T0, endedAt: T0 + 9000 }]);
    expect(elapsedMs(s, T0 + 60_000)).toBe(9000);
  });

  it('does not count or bridge the gap when the user continues', () => {
    const s = active(play([
      recover(runData('recording', [{ startedAt: T0, endedAt: null, fixes: first }])),
      resume(600_000), fix(fixAt(601_000, 1000)), fix(fixAt(602_000, 1005)),
    ]));
    expect(s.segments.map((x) => x.seq)).toEqual([0, 1]);
    expect(s.distanceM).toBeCloseTo(10, 1);
    expect(elapsedMs(s, T0 + 603_000)).toBe(5000);
  });

  it('can stop after recovery', () => {
    expect(play([recover(runData('paused', [{ startedAt: T0, endedAt: T0 + 1, fixes: [] }])), stop(9)])).toEqual(idle);
  });
});
