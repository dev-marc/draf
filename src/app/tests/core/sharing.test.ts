import { describe, expect, it } from 'vitest';
import { analyze } from '../../src/core/analysis/analyze';
import { choicesFor, FIRST_CHOICES, isLastFigure, SHARE_PARTS, type ShareChoices } from '../../src/core/sharing/choices';
import { hasLine, TRIM_CHOICES, trimRoute } from '../../src/core/sharing/trim';
import { T0 } from '../support/fixtures';

const M_PER_DEG = 111195;
/** `metres` north of a synthetic point, `seconds` after the start. */
const at = (seconds: number, metres: number, ele = 10) => ({ t: T0 + seconds * 1000, lat: -45 + metres / M_PER_DEG, lon: -30, ele });
/** At 3 m/s, with a point every `step` seconds. */
const straight = (metres: number, step = 1, from = 0) =>
  Array.from({ length: Math.floor((metres - from) / 3 / step) + 1 }, (_, i) => at((from / 3) + i * step, from + i * step * 3));
const north = (p: { lat: number }) => (p.lat + 45) * M_PER_DEG;

describe('trimRoute', () => {
  const none = { start: 0, finish: 0 };

  it.each(TRIM_CHOICES)('cuts exactly %i metres off both ends without a random extra', (metres) => {
    const { points, distanceM } = analyze([straight(6000)]);
    const { visible } = trimRoute(points, metres, none);
    expect(north(visible[0]!)).toBeCloseTo(metres, 0);
    expect(distanceM - north(visible.at(-1)!)).toBeCloseTo(metres, 0);
  });

  it('adds at most 100 metres, at each end by itself, and never goes above 1,000 metres', () => {
    const { points, distanceM } = analyze([straight(6000)]);
    for (const metres of TRIM_CHOICES) {
      const { visible } = trimRoute(points, metres, { start: 0.25, finish: 0.999 });
      expect(north(visible[0]!)).toBeCloseTo(Math.min(metres + 25, 1000), 0);
      expect(distanceM - north(visible.at(-1)!)).toBeCloseTo(Math.min(metres + 99.9, 1000), 0);
    }
  });

  it('is exact when the points are far apart', () => {
    const { points, distanceM } = analyze([straight(6000, 60)]);
    const { visible } = trimRoute(points, 400, none);
    expect(north(visible[0]!)).toBeCloseTo(400, 0);
    expect(distanceM - north(visible.at(-1)!)).toBeCloseTo(400, 0);
  });

  it('measures along the route, not in a straight line', () => {
    // Out and back: the start and finish are the same place.
    const out = straight(2001);
    const back = out.slice(0, -1).reverse().map((p, i) => ({ ...p, t: out.at(-1)!.t + (i + 1) * 1000 }));
    const { visible } = trimRoute(analyze([[...out, ...back]]).points, 400, none);
    expect(Math.min(...visible.map(north))).toBeGreaterThan(399);
    expect(Math.max(...visible.map(north))).toBeCloseTo(2001, 0);
  });

  it('never shows the place where the runner stood still at the start or finish', () => {
    const wait = Array.from({ length: 300 }, (_, i) => at(i, 0));
    const run = straight(3000).map((p) => ({ ...p, t: p.t + 300_000 }));
    const end = Array.from({ length: 300 }, (_, i) => ({ ...run.at(-1)!, t: run.at(-1)!.t + (i + 1) * 1000 }));
    const { visible } = trimRoute(analyze([[...wait, ...run, ...end]]).points, 200, none);
    expect(north(visible[0]!)).toBeGreaterThan(199);
    expect(north(visible.at(-1)!)).toBeLessThan(2801);
  });

  it('cuts through pauses near the ends, and never connects segments', () => {
    const { points, distanceM } = analyze([straight(150), straight(5000, 1, 300), straight(5400, 1, 5100)]);
    const { start, visible, finish } = trimRoute(points, 400, none);
    expect([...new Set(start.map((p) => p.segment))]).toEqual([0, 1]);
    expect([...new Set(visible.map((p) => p.segment))]).toEqual([1]);
    expect([...new Set(finish.map((p) => p.segment))]).toEqual([1, 2]);
    // 150 metres before the pause count, the jump during the pause does not.
    expect(north(visible[0]!)).toBeCloseTo(300 + 250, 0);
    expect(distanceM).toBeLessThan(5400);
  });

  it('leaves nothing of a route that is too short, and everything when it is off', () => {
    const { points } = analyze([straight(800)]);
    expect(trimRoute(points, 400, { start: 0.1, finish: 0 }).visible).toEqual([]);
    expect(trimRoute(points, null, none)).toEqual({ start: [], visible: points, finish: [] });
    expect(trimRoute([], 400, none).visible).toEqual([]);
  });
});

it('sees no line in one point, or in one place', () => {
  const point = { lat: 1, lon: 1, segment: 0 };
  expect([[], [point], [point, point], [point, { ...point, lat: 2, segment: 1 }]].map(hasLine)).toEqual([false, false, false, false]);
  expect(hasLine([point, { ...point, lat: 2 }])).toBe(true);
});

const ALL = Object.fromEntries(SHARE_PARTS.map((part) => [part, true])) as ShareChoices;
const only = (...parts: (keyof ShareChoices)[]) =>
  Object.fromEntries(SHARE_PARTS.map((part) => [part, parts.includes(part)])) as ShareChoices;

it('keeps at least one figure on', () => {
  expect(isLastFigure(only('distance', 'name', 'map'), 'distance')).toBe(true);
  expect(isLastFigure(only('distance', 'name', 'map'), 'name')).toBe(false);
  expect(isLastFigure(only('distance', 'total'), 'distance')).toBe(false);
  expect(isLastFigure(only('total'), 'distance')).toBe(false);
});

it('leaves elevation out of a run without altitude data, but always has a figure', () => {
  expect(choicesFor(only('elevation', 'total', 'name'), { hasElevation: true, hasDescription: true, hasLabels: true, hasGear: true })).toEqual(only('elevation', 'total', 'name'));
  expect(choicesFor(only('elevation', 'total', 'name'), { hasElevation: false, hasDescription: true, hasLabels: true, hasGear: true })).toEqual(only('total', 'name'));
  expect(choicesFor(only('elevation', 'name'), { hasElevation: false, hasDescription: true, hasLabels: true, hasGear: true })).toEqual(only('distance', 'name'));
});

it('leaves the description out of a run without one', () => {
  const [on, off] = [only('description', 'distance'), only('distance')];
  expect(choicesFor(on, { hasElevation: true, hasDescription: true, hasLabels: true, hasGear: true })).toEqual(on);
  expect(choicesFor(on, { hasElevation: true, hasDescription: false, hasLabels: true, hasGear: true })).toEqual(off);
});

it('leaves the labels out of a run without them', () => {
  const [on, off] = [only('labels', 'distance'), only('distance')];
  expect(choicesFor(on, { hasElevation: true, hasDescription: true, hasLabels: true, hasGear: true })).toEqual(on);
  expect(choicesFor(on, { hasElevation: true, hasDescription: true, hasLabels: false, hasGear: true })).toEqual(off);
  expect(FIRST_CHOICES.labels).toBe(true);
});

it('leaves gear out of a run without it', () => {
  const [on, off] = [only('gear', 'distance'), only('distance')];
  expect(FIRST_CHOICES.gear).toBe(true);
  expect(choicesFor(on, { hasElevation: true, hasDescription: true, hasLabels: true, hasGear: true })).toEqual(on);
  expect(choicesFor(on, { hasElevation: true, hasDescription: true, hasLabels: true, hasGear: false })).toEqual(off);
});
