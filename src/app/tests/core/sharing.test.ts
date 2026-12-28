import { describe, expect, it } from 'vitest';
import { analyze, paceSPerKm, type Analysis } from '../../src/core/analysis/analyze';
import { paceDomain, toChartRows } from '../../src/core/analysis/chart';
import { haversineM } from '../../src/core/analysis/geo';
import { parseShareHash, shareLink, toBase64Url } from '../../src/core/sharing/link';
import { choicesFor, FIRST_CHOICES, isLastFigure, SHARE_PARTS, type ShareChoices } from '../../src/core/sharing/choices';
import { parseSharedRun, routePoints, toSharedRun } from '../../src/core/sharing/payload';
import { evenly, shapeRoute } from '../../src/core/sharing/shape';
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
  ...newRun(), name: null, description: 'Windy.\nWith Kim.', status: 'finished', endedAt: T0 + 1e7, elapsedMs: analysis.elapsedS * 1000 + 400, distanceM: analysis.distanceM, movingS: analysis.movingS, pointCount: analysis.pointCount,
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

const ALL = Object.fromEntries(SHARE_PARTS.map((part) => [part, true])) as ShareChoices;
const only = (...parts: (keyof ShareChoices)[]) =>
  Object.fromEntries(SHARE_PARTS.map((part) => [part, parts.includes(part)])) as ShareChoices;

describe('the shared data', () => {
  const none = { start: 0, finish: 0 };
  const analysis = analyze([straight(3000), straight(6000, 1, 3300)]);
  const run = { ...summary(analysis), id: 'secret-id', name: 'Hills with Kim' };
  const { visible } = trimRoute(analysis.points, 400, { start: 0.5, finish: 0.5 });
  const shared = toSharedRun(run, analysis, visible, ALL);
  const text = JSON.stringify(shared);
  const keys = (choices: ShareChoices) => Object.keys(toSharedRun(run, analysis, visible, choices)).filter((key) => key !== 'version' && key !== 'type').sort();

  it('has the pace from the stored figures, as in the list, not the one of the analysis', () => {
    const shared = toSharedRun({ ...run, distanceM: 5000 }, { ...analysis, movingS: 1500, movingPaceSPerKm: 299 }, analysis.points, only('moving'));
    expect(shared.moving).toEqual({ s: 1500, paceSPerKm: 300 });
  });

  it('has the figures of the whole run, as on the activity page', () => {
    expect(shared).toMatchObject({
      name: 'Hills with Kim', distanceM: run.distanceM, moving: { s: analysis.movingS, paceSPerKm: paceSPerKm(analysis.movingS, run.distanceM) },
      total: { s: Math.floor(run.elapsedMs / 1000) }, elevation: { gainM: analysis.elevationGainM, lossM: analysis.elevationLossM },
      splits: analysis.splits.map(({ index, distanceM, durationS, elevationGainM }) => ({ index, distanceM, durationS, elevationGainM })),
    });
    expect(shared.total!.paceSPerKm).toBeCloseTo(run.elapsedMs / run.distanceM, 0);
    // Every 20 metres.
    expect(shared.paces!.slice(0, 3).map(({ km }) => km)).toEqual([0, 0.02, 0.04]);
    expect(shared.paces!.at(-1)!.km).toBeCloseTo(analysis.distanceM / 1000, 1);
  });

  it('has the date and time on the clock of the place', () => {
    // 20:30 UTC on 31 December is already the next year in India.
    const late = { ...run, startedAt: Date.UTC(2026, 11, 31, 20, 30), utcOffsetMin: 330 };
    expect(toSharedRun(late, analysis, visible, ALL)).toMatchObject({ date: '2027-01-01', time: '02:00' });
  });

  it.each<[string, ShareChoices, string[]]>([
    ['at first', { ...FIRST_CHOICES, map: true }, ['date', 'description', 'distanceM', 'moving', 'name', 'paces', 'route', 'splits']],
    ['only distance', only('distance'), ['distanceM', 'shape']],
    ['only moving time', only('moving'), ['moving', 'shape']],
    ['only total time', only('total'), ['shape', 'total']],
    ['only elevation', only('elevation'), ['elevation', 'shape']],
    ['distance and total time', only('distance', 'total'), ['distanceM', 'paces', 'shape', 'splits', 'total']],
    ['distance and elevation', only('distance', 'elevation'), ['distanceM', 'elevation', 'heights', 'shape']],
    ['the time of day', only('time', 'distance', 'map'), ['distanceM', 'route', 'time']],
    ['everything', ALL, ['date', 'description', 'distanceM', 'elevation', 'heights', 'moving', 'name', 'paces', 'route', 'splits', 'time', 'total']],
  ])('has only the parts that are on: %s', (_, choices, expected) => expect(keys(choices)).toEqual(expected));

  it('always has the type, whatever else is off', () => {
    for (const choices of [ALL, { ...FIRST_CHOICES, map: false }, ...SHARE_PARTS.map((part) => only(part))]) {
      expect(toSharedRun({ ...run, type: 'cycling' }, analysis, visible, choices).type).toBe('cycling');
      expect(toSharedRun({ ...run, type: 'walking' }, analysis, [], choices).type).toBe('walking');
    }
  });

  it('reads a type that this page does not know as no type', () => {
    const { type: _, ...rest } = shared;
    for (const type of ['rowing', 5, null, 'constructor']) expect(parseSharedRun(JSON.stringify({ ...shared, type }))).toEqual(rest);
  });

  it('leaves the climb out of the splits without elevation', () => {
    const { splits } = toSharedRun(run, analysis, visible, only('distance', 'moving'));
    expect(splits!.every((split) => !('elevationGainM' in split))).toBe(true);
  });

  it('has a shape without a place or a scale instead of a map', () => {
    const { shape } = toSharedRun(run, analysis, visible, only('distance'));
    const all = shape!.flat(2);
    expect(shape).toHaveLength(2);
    expect(all.every((n) => Number.isInteger(n) && n >= 0 && n <= 1000)).toBe(true);
    // As large as fits, for every run.
    expect([Math.min(...shape!.flat().map(([, y]) => y)), Math.max(...shape!.flat().map(([, y]) => y))]).toEqual([0, 1000]);
    expect(JSON.stringify(shape)).not.toMatch(/-/);
    // The same run elsewhere on the same latitude has the same shape.
    const moved = visible.map((p) => ({ ...p, lon: p.lon + 77 }));
    expect(toSharedRun(run, analysis, moved, only('distance')).shape).toEqual(shape);
    expect(shapeRoute(shape!)!.lines).toHaveLength(2);
  });

  it('does not tell the time by the number of points when both times are off', () => {
    const slow = analyze([straight(3000)]);
    const fast = analyze([straight(3000, 4)]);
    for (const choices of [only('distance'), only('distance', 'map'), only('distance', 'elevation', 'map')]) {
      const [a, b] = [slow, fast].map((one) => toSharedRun({ ...run, distanceM: 3000 }, one, one.points, choices));
      const count = (one: typeof a) => [one!.route?.flat().length, one!.shape?.flat().length, one!.heights?.length];
      expect(count(a), JSON.stringify(choices)).toEqual(count(b));
    }
  });

  it('does not tell the total time or a standstill when only the moving time is on', () => {
    const waiting = (seconds: number) => {
      const first = straight(3000);
      const wait = Array.from({ length: seconds }, (_, i) => at(1000 + i + 1, 3000));
      const rest = straight(6000).slice(1001).map((p) => ({ ...p, t: p.t + seconds * 1000 }));
      return analyze([[...first, ...wait, ...rest]]);
    };
    const [short, long] = [waiting(120), waiting(1200)];
    expect(long!.elapsedS - short!.elapsedS).toBe(1080);
    const [a, b] = [short, long].map((one) => toSharedRun(
      { ...run, distanceM: 6000, elapsedMs: one!.elapsedS * 1000 }, one!, one!.points, only('distance', 'moving', 'elevation', 'map'),
    ));
    expect(a!.total).toBeUndefined();
    for (const part of ['route', 'heights', 'paces'] as const) expect(a![part]!.flat().length, part).toBe(b![part]!.flat().length);
    // The time that the pace chart adds up to is far from the total time.
    const seconds = (one: typeof a) => one!.paces!.reduce((sum, { pace }) => sum + (pace ?? 0) * 0.02, 0);
    expect(Math.abs(seconds(b) - seconds(a))).toBeLessThan(60);
    // No place has many points.
    const places = b!.route!.flat().map(String);
    expect(new Set(places).size).toBe(places.length);
  });

  it('shows no heights where the phone had none', () => {
    const points = straight(6000).map((p, i) => ({ ...p, ele: i < 700 || i > 1500 ? null : 10 }));
    const partly = analyze([points]);
    const { heights, paces } = toSharedRun({ ...run, distanceM: 6000 }, partly, partly.points, only('distance', 'moving', 'elevation'));
    expect(heights![0]!.km).toBeGreaterThan(2);
    expect(heights!.at(-1)!.km).toBeLessThan(4.6);
    expect([paces![0]!.km, paces!.at(-1)!.km]).toEqual([0, 6]);
  });

  it('has a shape of only the visible part, which says nothing about the hidden ends', () => {
    // North, with 300 metres to the east before and after it. Those are hidden.
    const east = (m: number) => m / (M_PER_DEG * Math.cos((45 * Math.PI) / 180));
    const corner = analyze([Array.from({ length: 1201 }, (_, i) => {
      const m = i * 3;
      const p = at(i, Math.min(3000, Math.max(0, m - 300)));
      return { ...p, lon: p.lon + east(Math.min(m, 300) + Math.max(0, m - 3300)) };
    })]);
    const { shape } = toSharedRun(run, corner, trimRoute(corner.points, 400, none).visible, only('distance'));
    const xs = new Set(shape!.flat().map(([x]) => x));
    expect(shape!.flat().length).toBeGreaterThan(50);
    expect(xs.size).toBe(1);
  });

  it('limits a standstill in the paces to the chart, and shows pauses in the heights only with a time', () => {
    const crawl = analyze([[...straight(3000), ...Array.from({ length: 300 }, (_, i) => at(1001 + i, 3000 + i * 0.05)),
      ...straight(6000, 1, 3018).map((p) => ({ ...p, t: p.t + 300_000 }))]]);
    const slowest = (list: { pace: number | null }[]) => Math.max(...list.map(({ pace }) => pace ?? 0));
    const rows = toChartRows(crawl.points);
    const [, max] = paceDomain(rows)!;
    expect(slowest(rows)).toBeGreaterThan(max);
    expect(slowest(toSharedRun(run, crawl, crawl.points, only('distance', 'moving')).paces!)).toBeLessThanOrEqual(max);
    const gaps = (choices: ShareChoices) => toSharedRun(run, analysis, visible, choices).heights!.filter(({ ele }) => ele === null).length;
    expect([gaps(only('distance', 'elevation')), gaps(only('distance', 'elevation', 'moving'))]).toEqual([0, 1]);
  });

  it('keeps the segments apart, so that the page does not draw a line across a pause', () => {
    const [before, after] = shared.route!;
    expect(north({ lat: before!.at(-1)![0] })).toBeCloseTo(3000, 0);
    expect(north({ lat: after![0]![0] })).toBeCloseTo(3300, 0);
    expect(routePoints(shared.route!).map((p) => p.segment)).toEqual([...before!.map(() => 0), ...after!.map(() => 1)]);
  });

  it('has no coordinate near the start or finish', () => {
    const [first, last] = [analysis.points[0]!, analysis.points.at(-1)!];
    for (const choices of [ALL, only('distance', 'map')]) {
      const { route } = toSharedRun(run, analysis, visible, choices);
      expect(route).toHaveLength(2);
      for (const place of routePoints(route!)) {
        expect(haversineM(place, first)).toBeGreaterThan(449);
        expect(haversineM(place, last)).toBeGreaterThan(449);
      }
    }
    // Every number that could be a latitude of this run is in the route.
    expect(text.match(/-4[45]\.\d+/g)).toHaveLength(shared.route!.flat().length);
  });

  it('has only the agreed fields: no id or device', () => {
    const names = [...text.matchAll(/"(\w+)":/g)].map((match) => match[1]);
    expect([...new Set(names)].sort()).toEqual([
      'date', 'description', 'distanceM', 'durationS', 'ele', 'elevation', 'elevationGainM', 'gainM', 'heights', 'index', 'km', 'lossM',
      'moving', 'name', 'pace', 'paceSPerKm', 'paces', 'route', 's', 'splits', 'time', 'total', 'type', 'version',
    ]);
    expect(text).not.toMatch(/secret-id|Kolkata|17\d{8}/);
  });

  it('comes back the same, with and without a route', () => {
    expect(parseSharedRun(text)).toEqual(shared);
    const hidden = toSharedRun(run, analysis, [], ALL);
    expect([hidden.route, hidden.shape, hidden.distanceM]).toEqual([undefined, undefined, run.distanceM]);
    expect(parseSharedRun(JSON.stringify(hidden))).toEqual(hidden);
    const shape = toSharedRun(run, analysis, visible, only('distance'));
    expect(parseSharedRun(JSON.stringify(shape))).toEqual(shape);
  });

  it('still reads links from before version 1.2', () => {
    const old = {
      version: 1, distanceM: 3000, elapsedS: 1200, movingS: 1000, paceSPerKm: 400, movingPaceSPerKm: 333, elevationGainM: 5, elevationLossM: null,
      splits: [{ index: 1, distanceM: 1000, durationS: 333, elevationGainM: 5 }], chart: [{ km: 0.1, pace: 330, ele: null }],
      route: [[[1, 2], [1, 2.1]]],
    };
    expect(parseSharedRun(JSON.stringify(old))).toEqual({
      version: 2, distanceM: 3000, moving: { s: 1000, paceSPerKm: 333 }, total: { s: 1200, paceSPerKm: 400 },
      elevation: { gainM: 5, lossM: null }, splits: old.splits, paces: [{ km: 0.1, pace: 330 }], heights: [{ km: 0.1, ele: null }], route: old.route,
    });
    expect(parseSharedRun(JSON.stringify({ ...old, route: [] }))).not.toHaveProperty('route');
    expect(parseSharedRun(JSON.stringify({ ...old, chart: [{ km: 1, pace: 'x', ele: null }] }))).toBeNull();
  });

  it.each([
    ['no JSON', 'x'], ['null', 'null'], ['a list', '[]'], ['nothing', '{}'],
    ['a newer version', JSON.stringify({ ...shared, version: 3 })],
    ['text as a number', JSON.stringify({ ...shared, distanceM: '<b>1</b>' })],
    ['a place that does not exist', JSON.stringify({ ...shared, route: [[[91, 0], [0, 0]]] })],
    ['a shape outside its square', JSON.stringify({ ...shared, shape: [[[1001, 0], [0, 0]]] })],
    ['a date that does not exist', JSON.stringify({ ...shared, date: '2026-13-01' })],
    ['a time that does not exist', JSON.stringify({ ...shared, time: '24:00' })],
    ['a name that is a number', JSON.stringify({ ...shared, name: 5 })],
    ['a missing list', JSON.stringify({ ...shared, splits: null })],
    ['a wrong row', JSON.stringify({ ...shared, paces: [{ km: 1, pace: 'x' }] })],
  ])('refuses %s', (_, wrong) => expect(parseSharedRun(wrong)).toBeNull());
});

it('puts points at equal distances and keeps the last one', () => {
  expect(evenly([[0, 0], [3, 0], [3, 4]], 2)).toEqual([[0, 0], [2, 0], [3, 1], [3, 3], [3, 4]]);
  expect(evenly([], 2)).toEqual([]);
});

it('keeps at least one figure on', () => {
  expect(isLastFigure(only('distance', 'name', 'map'), 'distance')).toBe(true);
  expect(isLastFigure(only('distance', 'name', 'map'), 'name')).toBe(false);
  expect(isLastFigure(only('distance', 'total'), 'distance')).toBe(false);
  expect(isLastFigure(only('total'), 'distance')).toBe(false);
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

it('leaves elevation out of a run without altitude data, but always has a figure', () => {
  expect(choicesFor(only('elevation', 'total', 'name'), { hasElevation: true, hasDescription: true })).toEqual(only('elevation', 'total', 'name'));
  expect(choicesFor(only('elevation', 'total', 'name'), { hasElevation: false, hasDescription: true })).toEqual(only('total', 'name'));
  expect(choicesFor(only('elevation', 'name'), { hasElevation: false, hasDescription: true })).toEqual(only('distance', 'name'));
});

it('leaves the description out of a run without one', () => {
  const [on, off] = [only('description', 'distance'), only('distance')];
  expect(choicesFor(on, { hasElevation: true, hasDescription: true })).toEqual(on);
  expect(choicesFor(on, { hasElevation: true, hasDescription: false })).toEqual(off);
});

it('shares a description only when it is there and on, with its line breaks', () => {
  const analysis = analyze([straight(3000)]);
  const run = summary(analysis);
  const share = (over: Partial<RunSummary>, ...parts: Parameters<typeof only>) => toSharedRun({ ...run, ...over }, analysis, [], only(...parts));
  expect(share({}, 'description', 'distance').description).toBe('Windy.\nWith Kim.');
  expect('description' in share({}, 'distance', 'name')).toBe(false);
  expect(JSON.stringify(share({}, 'distance', 'name'))).not.toContain('Kim');
  expect('description' in share({ description: null }, 'description', 'distance')).toBe(false);
  const shared = share({ description: 'é🏃\n'.repeat(160) }, 'description', 'distance');
  expect(parseSharedRun(JSON.stringify(shared))).toEqual(shared);
  for (const description of [5, '', 'x'.repeat(2001)]) expect(parseSharedRun(JSON.stringify({ ...shared, description }))).toBeNull();
});
