import { describe, expect, it } from 'vitest';
import { analyze, type Analysis } from '../../src/core/analysis/analyze';
import { toChartRows } from '../../src/core/analysis/chart';
import { haversineM } from '../../src/core/analysis/geo';
import { parseShareHash, shareLink, toBase64Url } from '../../src/core/sharing/link';
import { parseSharedRun, routePoints, toSharedRun } from '../../src/core/sharing/payload';
import { hasLine, TRIM_CHOICES, trimRoute } from '../../src/core/sharing/trim';
import type { RunSummary } from '../../src/core/types';
import { newRun, T0 } from '../support/fixtures';

const M_PER_DEG = 111195;
/** `metres` north of a synthetic point, `seconds` after the start. */
const at = (seconds: number, metres: number, ele = 10) => ({ t: T0 + seconds * 1000, lat: -45 + metres / M_PER_DEG, lon: -30, ele });
/** At 3 m/s, with a point every `step` seconds. */
const straight = (metres: number, step = 1, from = 0) =>
  Array.from({ length: Math.floor((metres - from) / 3 / step) + 1 }, (_, i) => at((from / 3) + i * step, from + i * step * 3));
const summary = (analysis: Analysis): RunSummary => ({
  ...newRun(), status: 'finished', endedAt: T0 + 1e7, elapsedMs: analysis.elapsedS * 1000 + 400, distanceM: analysis.distanceM, pointCount: analysis.pointCount,
});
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

describe('the shared data', () => {
  const analysis = analyze([straight(3000), straight(6000, 1, 3300)]);
  const run = { ...summary(analysis), id: 'secret-id' };
  const shared = toSharedRun(run, analysis, trimRoute(analysis.points, 400, { start: 0.5, finish: 0.5 }).visible);
  const text = JSON.stringify(shared);

  it('has the figures of the whole run, as on the activity page', () => {
    expect(shared).toMatchObject({
      distanceM: run.distanceM, elapsedS: analysis.elapsedS, movingS: analysis.movingS,
      movingPaceSPerKm: analysis.movingPaceSPerKm, elevationGainM: analysis.elevationGainM, splits: analysis.splits,
    });
    expect(shared.chart).toHaveLength(toChartRows(analysis.points).length);
    expect(shared.chart.at(-1)!.km).toBeCloseTo(analysis.distanceM / 1000, 1);
  });

  it('keeps the segments apart, so that the page does not draw a line across a pause', () => {
    const [before, after] = shared.route;
    expect(north({ lat: before!.at(-1)![0] })).toBeCloseTo(3000, 0);
    expect(north({ lat: after![0]![0] })).toBeCloseTo(3300, 0);
    expect(routePoints(shared.route).map((p) => p.segment)).toEqual([...before!.map(() => 0), ...after!.map(() => 1)]);
  });

  it('has no coordinate near the start or finish', () => {
    const [first, last] = [analysis.points[0]!, analysis.points.at(-1)!];
    expect(shared.route).toHaveLength(2);
    for (const place of routePoints(shared.route)) {
      expect(haversineM(place, first)).toBeGreaterThan(449);
      expect(haversineM(place, last)).toBeGreaterThan(449);
    }
    // Every number that could be a latitude of this run is in the route.
    expect(text.match(/-4[45]\.\d+/g)).toHaveLength(shared.route.flat().length);
  });

  it('has only the agreed fields: no date, time of day, name or device', () => {
    expect(Object.keys(shared).sort()).toEqual([
      'chart', 'distanceM', 'elapsedS', 'elevationGainM', 'elevationLossM', 'movingPaceSPerKm', 'movingS', 'paceSPerKm', 'route', 'splits', 'version',
    ]);
    const names = [...text.matchAll(/"(\w+)":/g)].map((match) => match[1]);
    expect([...new Set(names)].sort()).toEqual([
      'chart', 'distanceM', 'durationS', 'elapsedS', 'ele', 'elevationGainM', 'elevationLossM', 'index', 'km',
      'movingPaceSPerKm', 'movingS', 'pace', 'paceSPerKm', 'route', 'splits', 'version',
    ]);
    expect(text).not.toMatch(/secret-id|2026|Kolkata|17\d{8}/);
  });

  it('comes back the same, and has no map when nothing is visible', () => {
    expect(parseSharedRun(text)).toEqual(shared);
    const hidden = toSharedRun(run, analysis, []);
    expect(hidden.route).toEqual([]);
    expect(hidden.distanceM).toBe(run.distanceM);
    expect(parseSharedRun(JSON.stringify(hidden))).toEqual(hidden);
  });

  it.each([
    ['no JSON', 'x'], ['null', 'null'], ['a list', '[]'], ['nothing', '{}'],
    ['a newer version', JSON.stringify({ ...shared, version: 2 })],
    ['text as a number', JSON.stringify({ ...shared, distanceM: '<b>1</b>' })],
    ['a place that does not exist', JSON.stringify({ ...shared, route: [[[91, 0], [0, 0]]] })],
    ['a missing list', JSON.stringify({ ...shared, splits: null })],
    ['a wrong row', JSON.stringify({ ...shared, chart: [{ km: 1, pace: 'x', ele: null }] })],
  ])('refuses %s', (_, wrong) => expect(parseSharedRun(wrong)).toBeNull());
});

describe('the link', () => {
  const [id, key] = ['a'.repeat(20) + '-_', 'B'.repeat(43)];

  it('has the id and the key only after the #', () => {
    const url = new URL(shareLink(id, key));
    expect([url.origin, url.pathname, url.search]).toEqual(['https://share.draf.run', '/', '']);
    expect(parseShareHash(url.hash)).toEqual({ id, key });
  });

  it.each(['', '#', `#${id}`, `#${id}.`, `#${id}.${key.slice(1)}`, `#${id}.${key}x`, `${id}.${key}`, `#../${id}.${key}`])(
    'refuses the incomplete part %s', (hash) => expect(parseShareHash(hash)).toBeNull());

  it('writes bytes as base64url', () => {
    expect(toBase64Url(Buffer.from([251, 255, 191, 1]).toString('base64'))).toBe(Buffer.from([251, 255, 191, 1]).toString('base64url'));
  });
});
