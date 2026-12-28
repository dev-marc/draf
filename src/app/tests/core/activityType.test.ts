import { describe, expect, it } from 'vitest';
import { ACTIVITY_ICONS } from '../../src/core/activityIcons';
import { ACTIVITY_TYPES, readActivityType, rulesOf, speedOf } from '../../src/core/activityType';
import { SPEED_STEPS, speedDomain, toChartRows, toSpeedRows, niceTicks } from '../../src/core/analysis/chart';
import { writeGpx } from '../../src/core/gpx';
import { reduce, type RecorderState } from '../../src/core/recorder';
import { analyzeRun } from '../../src/core/runAnalysis';
import { fixAt, newRun, runData, T0 } from '../support/fixtures';

const FOOT = ['road', 'trail', 'walking'] as const;
const WHEELS = ['cycling', 'mountainbiking'] as const;
const all = [...FOOT, ...WHEELS];

it('has five types, each with its own icon', () => {
  expect(ACTIVITY_TYPES).toEqual(all);
  expect(new Set(ACTIVITY_TYPES.map((type) => ACTIVITY_ICONS[type])).size).toBe(5);
});

it('uses speed and a limit of 100 km/h only on wheels', () => {
  expect(FOOT.map((type) => rulesOf(type))).toEqual(FOOT.map(() => expect.objectContaining({ usesSpeed: false, maxSpeedMps: 10 })));
  for (const type of WHEELS) {
    expect(rulesOf(type).usesSpeed).toBe(true);
    expect(rulesOf(type).maxSpeedMps * 3.6).toBeCloseTo(100, 6);
  }
});

it('turns a pace into km/h', () => {
  expect([speedOf(120), speedOf(360), speedOf(null), speedOf(0)]).toEqual([30, 10, null, null]);
});

it.each([undefined, null, 'swimming', 3, '', 'constructor'])('reads the unknown type %j as road running', (value) =>
  expect(readActivityType(value)).toBe('road'));

describe('the maximum speed', () => {
  const fixes = (kmPerH: number) => Array.from({ length: 121 }, (_, s) => fixAt(s * 1000, (s * kmPerH) / 3.6));
  const live = (type: (typeof all)[number], kmPerH: number) => {
    let state: RecorderState = reduce({ phase: 'idle' }, { type: 'START', run: newRun({ type }) });
    for (const fix of fixes(kmPerH)) state = reduce(state, { type: 'FIX', fix });
    if (state.phase === 'idle') throw new Error('expected an active run');
    return state.distanceM;
  };
  const analysed = (type: (typeof all)[number], kmPerH: number) =>
    analyzeRun(runData('finished', [{ startedAt: T0, endedAt: T0 + 120_000, fixes: fixes(kmPerH) }], { type }))?.distanceM ?? 0;

  it.each(WHEELS)('counts 60 and 95 km/h completely for %s, live and in the analysis', (type) => {
    for (const speed of [60, 95]) {
      const expected = (120 * speed) / 3.6;
      expect(Math.abs(live(type, speed) / expected - 1)).toBeLessThan(0.01);
      expect(Math.abs(analysed(type, speed) / expected - 1)).toBeLessThan(0.01);
    }
  });

  it('does not count 60 km/h on foot, or 110 km/h on wheels', () => {
    for (const [type, speed] of [...FOOT.map((t) => [t, 60] as const), ...WHEELS.map((t) => [t, 110] as const)]) {
      expect([type, live(type, speed)]).toEqual([type, 0]);
      expect(analysed(type, speed)).toBeLessThan(50);
    }
  });

  it('is the same after the app was closed halfway', () => {
    const data = runData('recording', [{ startedAt: T0, endedAt: null, fixes: fixes(60) }], { type: 'cycling' });
    const state = reduce({ phase: 'idle' }, { type: 'RECOVER', data });
    expect(state).toMatchObject({ run: { type: 'cycling' }, distanceM: live('cycling', 60) });
  });

  it('gives a chart of the speed, with round numbers and nothing below zero', () => {
    const analysis = analyzeRun(runData('finished', [{ startedAt: T0, endedAt: T0 + 120_000, fixes: fixes(30) }], { type: 'cycling' }))!;
    const rows = toSpeedRows(toChartRows(analysis.points));
    const speeds = rows.flatMap(({ speed }) => speed ?? []);
    expect(speeds.length).toBeGreaterThan(10);
    expect(speeds.every((speed) => Math.abs(speed - 30) < 1)).toBe(true);
    const [low, high] = speedDomain(rows)!;
    expect([low >= 0, low < 30, high > 30, niceTicks(low, high, SPEED_STEPS).length > 1]).toEqual([true, true, true, true]);
    expect(speedDomain([])).toBeNull();
  });
});

it('has the type in the GPX file', () => {
  const data = (type: (typeof all)[number]) => runData('finished', [{ startedAt: T0, endedAt: T0 + 1000, fixes: [fixAt(0, 0)] }], { type });
  const typeOf = (gpx: string) => /<type>(.*)<\/type>/.exec(gpx)?.[1];
  expect(all.map((type) => typeOf(writeGpx(data(type), 'x')))).toEqual(all.map((type) => rulesOf(type).gpx));
  expect(typeOf(writeGpx(data('road'), 'x'))).toBe('running');
});
