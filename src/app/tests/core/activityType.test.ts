import { describe, expect, it } from 'vitest';
import { ACTIVITY_ICONS } from '../../src/core/activityIcons';
import { ACTIVITY_TYPES, readActivityType, rulesOf, speedOf, type ActivityType } from '../../src/core/activityType';
import { SPEED_STEPS, paceDomain, speedDomain, toChartRows, toPaceRows, toSpeedRows, niceTicks } from '../../src/core/analysis/chart';
import { writeGpx } from '../../src/core/gpx';
import { reduce, type RecorderState } from '../../src/core/recorder';
import { analyzeRun } from '../../src/core/runAnalysis';
import { fixAt, newRun, runData, T0 } from '../support/fixtures';

const FOOT = ['road', 'trail', 'bootcamp', 'walking'] as const;
const WHEELS = ['cycling', 'mountainbiking'] as const;
/** With speed and the high limit. */
const FAST = [...WHEELS, 'other'] as const;
const all = [...FOOT, ...WHEELS, 'swimming', 'other'] as const;

it('has eight types, each with its own icon', () => {
  expect(ACTIVITY_TYPES).toEqual(all);
  expect(new Set(ACTIVITY_TYPES.map((type) => ACTIVITY_ICONS[type])).size).toBe(8);
});

it('uses speed and a limit of 100 km/h only on wheels and for other activities', () => {
  expect(FOOT.map((type) => rulesOf(type))).toEqual(FOOT.map(() => expect.objectContaining({ usesSpeed: false, maxSpeedMps: 10 })));
  for (const type of FAST) {
    expect(rulesOf(type).usesSpeed).toBe(true);
    expect(rulesOf(type).maxSpeedMps * 3.6).toBeCloseTo(100, 6);
  }
});

it('gives a bootcamp the limits of road running', () => {
  expect(rulesOf('bootcamp')).toEqual({ ...rulesOf('road'), word: 'Bootcamp' });
});

it('gives another activity the rules of cycling', () => {
  expect(rulesOf('other')).toEqual({ ...rulesOf('cycling'), word: 'Activity', gpx: 'other' });
});

it('turns a pace into km/h', () => {
  expect([speedOf(120), speedOf(360), speedOf(null), speedOf(0)]).toEqual([30, 10, null, null]);
});

it.each([undefined, null, 'rowing', 3, '', 'constructor'])('reads the unknown type %j as road running', (value) =>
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

  it.each(FAST)('counts 60 and 95 km/h completely for %s, live and in the analysis', (type) => {
    for (const speed of [60, 95]) {
      const expected = (120 * speed) / 3.6;
      expect(Math.abs(live(type, speed) / expected - 1)).toBeLessThan(0.01);
      expect(Math.abs(analysed(type, speed) / expected - 1)).toBeLessThan(0.01);
    }
  });

  it('does not count 60 km/h on foot, or 110 km/h on wheels or for other activities', () => {
    for (const [type, speed] of [...FOOT.map((t) => [t, 60] as const), ...FAST.map((t) => [t, 110] as const)]) {
      expect([type, live(type, speed)]).toEqual([type, 0]);
      expect(analysed(type, speed)).toBeLessThan(50);
    }
  });

  it('counts a swim up to 10 km/h, live and in the analysis', () => {
    for (const speed of [1.5, 3, 9.5]) {
      expect(Math.abs(live('swimming', speed) - (120 * speed) / 3.6)).toBeLessThan(3);
      expect(Math.abs(analysed('swimming', speed) / ((120 * speed) / 3.6) - 1)).toBeLessThan(0.01);
    }
    expect(live('swimming', 12)).toBe(0);
    expect(analysed('swimming', 12)).toBeLessThan(50);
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

describe('a slow swim', () => {
  // 4:00 per 100 m for 1250 m, with a rest of a minute after 500 m.
  const SPEED = 100 / 240;
  const fixes = [
    ...Array.from({ length: 1201 }, (_, s) => fixAt(s * 1000, s * SPEED)),
    ...Array.from({ length: 60 }, (_, s) => fixAt((1201 + s) * 1000, 500)),
    ...Array.from({ length: 1800 }, (_, s) => fixAt((1261 + s) * 1000, 500 + (s + 1) * SPEED)),
  ];
  const as = (type: ActivityType) => analyzeRun(runData('finished', [{ startedAt: T0, endedAt: T0 + 3_061_000, fixes }], { type }))!;

  it('counts completely as moving, without the rest, and has splits of 500 m', () => {
    const { distanceM, movingS, movingPaceSPerKm, splits } = as('swimming');
    expect(Math.abs(distanceM - 1250)).toBeLessThan(5);
    expect(Math.abs(movingS - 3000)).toBeLessThan(15);
    expect(Math.abs(movingPaceSPerKm! / 10 - 240)).toBeLessThan(1);
    expect(splits.map(({ index, distanceM }) => [index, Math.round(distanceM / 10)])).toEqual([[1, 50], [2, 50], [3, 25]]);
  });

  it('is standing still for every other type', () => {
    for (const type of ['road', 'bootcamp', 'cycling'] as const) expect(as(type).distanceM).toBeLessThan(10);
  });

  it('has a chart with the pace per 100 m', () => {
    const rows = toPaceRows(toChartRows(as('swimming').points), 100);
    const paces = rows.flatMap(({ pace }) => pace ?? []);
    expect(paces.length).toBeGreaterThan(100);
    expect(paces.toSorted((a, b) => a - b)[Math.floor(paces.length / 2)]).toBeCloseTo(240, 0);
    const [low, high] = paceDomain(rows)!;
    expect(low < 240 && high > 240 && high < 1000).toBe(true);
  });
});

it('has the type in the GPX file', () => {
  const data = (type: (typeof all)[number]) => runData('finished', [{ startedAt: T0, endedAt: T0 + 1000, fixes: [fixAt(0, 0)] }], { type });
  const typeOf = (gpx: string) => /<type>(.*)<\/type>/.exec(gpx)?.[1];
  expect(all.map((type) => typeOf(writeGpx(data(type), 'x', [])))).toEqual(all.map((type) => rulesOf(type).gpx));
  expect(typeOf(writeGpx(data('road'), 'x', []))).toBe('running');
});
