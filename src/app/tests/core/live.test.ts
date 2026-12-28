import { describe, expect, it } from 'vitest';
import type { ActivityType } from '../../src/core/activityType';
import { haversineM } from '../../src/core/analysis/geo';
import { reduce, type RecorderEvent, type RecorderState } from '../../src/core/recorder';
import type { Fix } from '../../src/core/types';
import { deepFreeze, fixAt, newRun, runData, T0 } from '../support/fixtures';

const play = (type: ActivityType, ...events: RecorderEvent[]) => {
  let state: RecorderState = reduce({ phase: 'idle' }, { type: 'START', run: newRun({ type }) });
  for (const event of events) state = deepFreeze(reduce(state, event));
  if (state.phase === 'idle') throw new Error('expected an active run');
  return state;
};
const fix = (f: Fix): RecorderEvent => ({ type: 'FIX', fix: f });
const line = (from: number, seconds: number, speed: number, startM = 0, over: Partial<Fix> = {}) =>
  Array.from({ length: seconds + 1 }, (_, s) => fix(fixAt((from + s) * 1000, startM + s * speed, over)));
const live = (type: ActivityType, ...events: RecorderEvent[]) => play(type, ...events).live;
const count = (track: unknown[][]) => track.map((part) => part.length);

describe('the current pace', () => {
  it.each([['road', 3], ['walking', 1.4], ['cycling', 9], ['swimming', 0.8], ['swimming', 0.35]] as const)(
    'of %s at %d m/s is right and steady', (type, speed) => {
      for (const seconds of [20, 21, 22, 23, 24]) {
        expect(live(type, ...line(0, seconds, speed)).paceSPerKm! / (1000 / speed)).toBeCloseTo(1, 2);
      }
    });

  it('is not there in the first seconds', () => {
    expect(live('road').paceSPerKm).toBeNull();
    expect(live('road', ...line(0, 4, 3)).paceSPerKm).toBeNull();
    expect(live('road', ...line(0, 5, 3)).paceSPerKm).not.toBeNull();
  });

  it('follows a change within 15 seconds', () => {
    expect(live('road', ...line(0, 60, 2), ...line(61, 15, 4, 124)).paceSPerKm).toBeCloseTo(250, 0);
  });

  // A step pattern that does not fit in the 15 seconds, so that there is always some speed left.
  it('is gone when standing still, also with the jitter of GPS', () => {
    const still = Array.from({ length: 40 }, (_, s) => fix(fixAt((61 + s) * 1000, 180 + (s % 4) - 1.5)));
    for (let seconds = 16; seconds <= 40; seconds++) {
      expect(live('road', ...line(0, 60, 3), ...still.slice(0, seconds)).paceSPerKm).toBeNull();
    }
  });

  it('is gone after resuming, a gap and a lasting jump, instead of counting what was between', () => {
    const before = line(0, 30, 3);
    const paused: RecorderEvent[] = [{ type: 'PAUSE', at: T0 + 31_000 }, { type: 'RESUME', at: T0 + 60_000 }];
    expect(live('road', ...before, ...paused, fix(fixAt(61_000, 900))).paceSPerKm).toBeNull();
    expect(live('road', ...before, fix(fixAt(90_000, 200))).paceSPerKm).toBeNull();
    expect(live('road', ...before, ...line(31, 4, 3, 5000)).paceSPerKm).toBeNull();
  });
});

describe('the direction', () => {
  const at = (s: number, north: number, east: number) => fix(fixAt(s * 1000, north, { lon: -30 + east / (111195 * Math.cos(Math.PI / 4)) }));

  it.each([[0, 1, 0], [90, 0, 1], [180, -1, 0], [270, 0, -1], [45, 1, 1]])('is %d degrees', (degrees, north, east) => {
    const { heading } = live('road', ...Array.from({ length: 12 }, (_, s) => at(s, s * 3 * north, s * 3 * east)));
    // From 0 to 360, so close to north it can be on either side.
    expect(Math.abs(((heading! - degrees + 540) % 360) - 180)).toBeLessThan(1);
  });

  it('is unknown at first, and stays when standing still, pausing and resuming', () => {
    const east = Array.from({ length: 20 }, (_, s) => at(s, 0, s * 3));
    const still = Array.from({ length: 30 }, (_, s) => at(20 + s, (s % 3) - 1, 57));
    expect(live('road', at(0, 0, 0)).heading).toBeNull();
    const events: RecorderEvent[] = [...east, ...still, { type: 'PAUSE', at: T0 + 50_000 }, { type: 'RESUME', at: T0 + 90_000 }];
    // Jitter of a metre turns it a few degrees at most.
    expect(Math.abs(live('road', ...events).heading! - 90)).toBeLessThan(10);
    expect(live('road', ...events, at(91, 300, 57)).heading).toBe(live('road', ...events).heading);
  });
});

describe('the track and position', () => {
  it('is one line in parts that meet, of which only the last one changes', () => {
    const [a, b] = [live('road', ...line(0, 250, 3)), live('road', ...line(0, 251, 3))];
    expect(count(a.track)).toEqual([100, 100, 53]);
    expect(a.track[1]![0]).toEqual(a.track[0]!.at(-1));
    expect(a.track[2]![0]).toEqual(a.track[1]!.at(-1));
    expect(b.track.slice(0, 2)).toEqual(a.track.slice(0, 2));
    expect(a.position).toEqual(a.track.at(-1)!.at(-1));
  });

  it('starts a new line after a pause, and after a lasting jump', () => {
    const { track } = live('road', ...line(0, 10, 3), { type: 'PAUSE', at: T0 + 11_000 }, { type: 'RESUME', at: T0 + 60_000 }, ...line(61, 10, 3, 500));
    expect(count(track)).toEqual([11, 11]);
    expect(haversineM(track[0]!.at(-1)!, track[1]![0]!)).toBeGreaterThan(400);
    expect(count(live('road', ...line(0, 10, 3), ...line(11, 10, 3, 5000)).track)).toEqual([11, 8]);
  });

  it('keeps the position when a fix is inaccurate or impossible', () => {
    const before = line(0, 10, 3);
    const { position } = live('road', ...before);
    expect(live('road', ...before, fix(fixAt(11_000, 60, { acc: 80 }))).position).toEqual(position);
    expect(live('road', ...before, fix(fixAt(11_000, 4000))).position).toEqual(position);
  });

  it('is back after the app was closed, without a current pace once recording goes on', () => {
    const fixes = line(0, 150, 3).flatMap((event) => (event.type === 'FIX' ? [event.fix] : []));
    const state = reduce({ phase: 'idle' }, { type: 'RECOVER', data: runData('recording', [{ startedAt: T0, endedAt: null, fixes }]) });
    const same = live('road', ...line(0, 150, 3));
    expect(state).toMatchObject({ phase: 'paused', live: { track: same.track, position: same.position, heading: same.heading } });
    expect(reduce(state, { type: 'RESUME', at: T0 + 200_000 })).toMatchObject({ live: { paceSPerKm: null, position: same.position } });
  });

  it('recovers a day of recording within seconds', () => {
    const fixes = line(0, 86_400, 3).flatMap((event) => (event.type === 'FIX' ? [event.fix] : []));
    const started = performance.now();
    reduce({ phase: 'idle' }, { type: 'RECOVER', data: runData('recording', [{ startedAt: T0, endedAt: null, fixes }]) });
    expect(performance.now() - started).toBeLessThan(5000);
  });
});
