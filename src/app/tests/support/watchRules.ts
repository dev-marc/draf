import { elapsedMs, reduce, type RecorderEvent, type RecorderState } from '../../src/core/recorder';
import type { ActivityType } from '../../src/core/activityType';
import type { Fix, RunData } from '../../src/core/types';
import { newRun, runData, T0 } from './fixtures';

/** The watch app has its own copy of the recording rules, in src/watch/. Swimming is not on the watch. */
export const WATCH_TYPES: ActivityType[] = ['road', 'trail', 'bootcamp', 'walking', 'cycling', 'mountainbiking', 'other'];

type Step = { fix: Fix } | { pause: number } | { resume: number } | { stop: number } | { kill: true };

/** Always the same numbers from 0 up to 1, without a short period. */
function random(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

const M_PER_DEG = 111195;
const at = (s: number, north: number, east: number, acc: number | null = 5): Step => ({
  fix: { t: T0 + Math.round(s * 1000), lat: -45 + north / M_PER_DEG, lon: -30 + east / (M_PER_DEG * Math.SQRT1_2), alt: 52.5, mslAlt: 7.5, acc },
});

/** Somebody who moves with a changing speed and direction, and GPS that is a few metres off. */
function moving(seed: number, from: number, seconds: number, speed: number, jitterM = 2): Step[] {
  const next = random(seed);
  let [north, east, direction] = [0, 0, next() * 6];
  return Array.from({ length: seconds }, (_, i) => {
    direction += (next() - 0.5) * 0.3;
    const step = speed * (0.7 + next() * 0.6);
    north += Math.cos(direction) * step;
    east += Math.sin(direction) * step;
    const off = () => (next() - 0.5) * 2 * jitterM;
    return at(from + i + next() * 0.2, north + off(), east + off(), next() < 0.05 ? 45 : 4 + next() * 8);
  });
}

const line = (from: number, count: number, startM: number, stepM: number, acc: number | null = 5): Step[] =>
  Array.from({ length: count }, (_, i) => at(from + i, startM + i * stepM, 0, acc));
const time = (s: number) => T0 + s * 1000;

const SPEEDS: Record<string, number> = { road: 3, trail: 2.5, bootcamp: 1.5, walking: 1.3, cycling: 8, mountainbiking: 5, other: 6 };

const CASES: { name: string; type: ActivityType; steps: Step[] }[] = [
  ...WATCH_TYPES.map((type, i) => ({ name: `moving-${type}`, type, steps: [...moving(i + 1, 1, 90, SPEEDS[type]!), { pause: time(95) }, { stop: time(99) }] })),
  // The speed limits of the types differ: only those on wheels can do 20 metres per second, and nobody 30.
  ...WATCH_TYPES.map((type) => ({ name: `fast-${type}`, type, steps: line(1, 12, 0, 20) })),
  ...WATCH_TYPES.map((type) => ({ name: `too-fast-${type}`, type, steps: line(1, 12, 0, 30) })),
  // Just below and above the limits of 36 and 100 km/h.
  ...WATCH_TYPES.flatMap((type) => [9.9, 10.1, 27.7, 27.9].map((speed) => ({ name: `${speed}-${type}`, type, steps: line(1, 8, 0, speed) }))),
  { name: 'standing-still', type: 'road', steps: moving(20, 1, 60, 0) },
  { name: 'small-steps', type: 'walking', steps: line(1, 30, 0, 0.6) },
  { name: 'slower-than-moving', type: 'walking', steps: line(1, 30, 0, 0.4) },
  { name: 'weak-and-unknown-accuracy', type: 'road', steps: [...line(1, 5, 0, 4, 30), ...line(6, 5, 20, 4, 30.1), ...line(11, 5, 40, 4, null)] },
  { name: 'short-jump', type: 'road', steps: [...line(1, 5, 0, 4), ...line(6, 4, 500, 4), ...line(10, 5, 36, 4)] },
  { name: 'lasting-jump', type: 'road', steps: [...line(1, 5, 0, 4), ...line(6, 10, 500, 4)] },
  { name: 'jump-that-does-not-hold-together', type: 'road', steps: [...line(1, 5, 0, 4), ...line(6, 8, 500, 90)] },
  { name: 'late-and-double', type: 'road', steps: [at(1, 0, 0), at(3, 8, 0), at(2, 4, 0), at(3, 9, 0), at(4, 12, 0)] },
  { name: 'clock-ahead-of-gps', type: 'road', steps: [at(-3600, 0, 0), at(-3600, 0, 0), at(-3599, 4, 0), at(-3598, 8, 0), at(-3597, 12, 0)] },
  { name: 'cached-position', type: 'road', steps: [at(-90, 900, 0), at(1, 0, 0), at(2, 4, 0), at(3, 8, 0)] },
  { name: 'gap', type: 'road', steps: [...line(1, 8, 0, 3), ...line(40, 8, 120, 3)] },
  {
    name: 'pauses', type: 'road',
    steps: [
      ...line(1, 8, 0, 4), { pause: time(9) }, { pause: time(10) }, at(11, 100, 0), { resume: time(60) }, { resume: time(61) }, { stop: time(62) },
      ...line(61, 8, 200, 4), { pause: time(70) }, { stop: time(75) }, { stop: time(76) }, { resume: time(77) },
    ],
  },
  { name: 'clock-set-back', type: 'road', steps: [...line(1, 3, 0, 4), { pause: time(-20) }, { resume: time(-10) }] },
  { name: 'killed-while-recording', type: 'trail', steps: [...moving(30, 1, 30, 2.5), { kill: true }, { resume: time(300) }, ...moving(31, 301, 30, 2.5), { pause: time(335) }, { stop: time(336) }] },
  { name: 'killed-while-paused', type: 'cycling', steps: [...line(1, 10, 0, 8), { pause: time(12) }, { kill: true }, { stop: time(90) }] },
  { name: 'killed-without-a-position', type: 'road', steps: [{ kill: true }, { resume: time(40) }, ...line(41, 6, 0, 4)] },
  { name: 'killed-with-the-clock-ahead', type: 'road', steps: [...line(-3600, 12, 0, 4), { kill: true }] },
  { name: 'killed-during-a-jump', type: 'road', steps: [...line(1, 5, 0, 4), ...line(6, 3, 500, 4), { kill: true }, { resume: time(30) }, ...line(31, 5, 512, 4)] },
];

const HEADER = `# Written by the recording rules of the phone app, in src/app/tests/support/watchRules.ts. All data is made up.
# The tests of the watch app in src/watch/ replay it, so that both keep the same rules.
# After a change of the rules: UPDATE_WATCH_RULES=1 npx vitest run tests/core/watchRules.test.ts in src/app, and then change the watch app.
# case <name> <type> <start> | fix <t> <lat> <lon> <accuracy> | pause, resume or stop <t> | kill: the app was closed by Android
# Each result: phase, metres, accurate points, milliseconds at the time of the step, and seconds per kilometre.
`;

export function renderWatchRules(): string {
  const lines: string[] = [];
  for (const { name, type, steps } of CASES) {
    const run = newRun({ type });
    let state: RecorderState = reduce({ phase: 'idle' }, { type: 'START', run });
    /** What the storage would have: the accepted fixes of each segment. */
    let stored: Fix[][] = [[]];
    let now = T0;
    lines.push(`case ${name} ${type} ${T0}`);
    for (const step of steps) {
      let text: string;
      const before = state;
      if ('kill' in step) {
        text = 'kill';
        if (before.phase === 'idle') throw new Error(name);
        const data: RunData = runData(before.phase, before.segments.map(({ seq: _, ...segment }, i) => ({ ...segment, fixes: stored[i]! })), run);
        state = reduce({ phase: 'idle' }, { type: 'RECOVER', data });
      } else if ('fix' in step) {
        const { fix } = step;
        now = Math.max(now, fix.t);
        text = `fix ${fix.t} ${fix.lat} ${fix.lon} ${fix.acc ?? '-'}`;
        state = reduce(before, { type: 'FIX', fix });
        if (state !== before && state.phase === 'recording' && state.lastFix === fix) stored.at(-1)!.push(fix);
      } else {
        const [kind, t] = Object.entries(step)[0] as ['pause' | 'resume' | 'stop', number];
        now = Math.max(now, t);
        text = `${kind} ${t}`;
        state = reduce(before, { type: kind.toUpperCase(), at: t } as RecorderEvent);
        if (state !== before && kind === 'resume') stored = [...stored, []];
      }
      const result = state.phase === 'idle'
        ? 'idle'
        // The watch shows no pace in a pause.
        : [state.phase, state.distanceM, state.pointCount, elapsedMs(state, now), (state.phase === 'recording' ? state.live.paceSPerKm : null) ?? '-'].join(' ');
      lines.push(`${text} => ${result}`);
    }
  }
  return `${HEADER}${lines.join('\n')}\n`;
}
