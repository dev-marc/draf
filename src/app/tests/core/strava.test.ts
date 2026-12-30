import { describe, expect, it } from 'vitest';
import type { GearInfo } from '../../src/core/gear';
import { labelKey } from '../../src/core/labels';
import { parseDate, readActivities } from '../../src/core/strava/activities';
import { parseCsv } from '../../src/core/strava/csv';
import { choose, compare, EVERYTHING, rowsOf, spaceFor, type Phone } from '../../src/core/strava/plan';
import { readFit, readGpx, readTcx, type Route } from '../../src/core/strava/route';
import type { RunSummary } from '../../src/core/types';
import { newRun } from '../support/fixtures';
import { csvOf, fitOf, gpxOf, points, START, tcxOf, type Row } from '../support/strava';

const read = (rows: Row[]) => readActivities(csvOf(rows)).activities;

describe('the CSV file', () => {
  it('reads quotes, commas and line breaks in a value', () => {
    expect(parseCsv('\uFEFFa,b,c\r\n"1, 2","zeg ""hoi""\nen dag",\n,,3')).toEqual([['a', 'b', 'c'], ['1, 2', 'zeg "hoi"\nen dag', ''], ['', '', '3']]);
    expect(parseCsv('a,b\n1,\n')).toEqual([['a', 'b'], ['1', '']]);
  });

  it('keeps the whole rows of a file that was cut off', () => {
    expect(parseCsv('a,b\n1,2\n3,"half')).toEqual([['a', 'b'], ['1', '2']]);
  });

  it.each([
    ['5 nov 2026, 12:34:56', Date.UTC(2026, 10, 5, 12, 34, 56)], ['1 mrt 1999, 7:05:00', Date.UTC(1999, 2, 1, 7, 5)],
    ['1 mei 2020, 23:59:59', Date.UTC(2020, 4, 1, 23, 59, 59)], ['5 okt. 2020, 00:00:00', Date.UTC(2020, 9, 5)],
    ['31 feb 2020, 10:00:00', null], ['May 1, 2020, 1:00:00 PM', null], ['1 xyz 2020, 10:00:00', null], ['1 mei 2020, 24:00:00', null], ['', null],
  ])('reads the date %s', (text, at) => { expect(parseDate(text)).toBe(at); });

  it('reads an activity, with the metres and seconds that are not rounded', () => {
    expect(read([{
      id: '123', name: '  Lange   duurloop ', description: 'Met "wind",\nen regen', elapsed: '3600', gear: 'Merk  Model (2019)', file: 'activities/9.tcx.gz',
      media: 'media/a.jpg|media/b.mp4|media/c.jpg|media/d.jpg|media/e.jpg', tags: 'running|long_run|race',
    }])).toEqual([{
      id: 'strava-123', startedAt: START, name: 'Lange duurloop', description: 'Met "wind",\nen regen', type: 'road', kind: 'Hardloopsessie', isOffroad: false,
      elapsedMs: 3_600_000, distanceM: 5021.5, gear: { name: 'Merk Model (2019)', isBike: false }, tags: ['long_run', 'race'],
      file: 'activities/9.tcx.gz', photos: ['media/a.jpg', 'media/c.jpg', 'media/d.jpg'],
    }]);
  });

  it.each([
    ['Hardloopsessie', '', 'road'], ['Hardloopsessie', 'offroad|running', 'trail'], ['Trailrun', '', 'trail'], ['Fietsrit', 'riding', 'cycling'],
    ['Fietsrit', 'riding|offroad', 'mountainbiking'], ['E-bike-rit', '', 'cycling'], ['Mountainbikerit', '', 'mountainbiking'], ['Wandeling', '', 'walking'],
    ['Hike', '', 'walking'], ['Zwemmen', '', 'swimming'], ['Krachttraining', '', 'other'], ['constructor', 'constructor', 'other'], ['Nieuw', '', 'other'],
    ['Nieuw', 'running|offroad', 'other'], ['Wandeling', 'offroad', 'walking'],
  ])('makes %s with tags "%s" a %s activity', (kind, tags, type) => { expect(read([{ kind, tags }])[0]!.type).toBe(type); });

  it('recognizes a mountain bike ride by its name', () => {
    const type = (name: string, kind = 'Fietsrit') => read([{ name, kind }])[0]!.type;
    expect(['MTB Route', 'Voorbeeld mtb', 'ATB-tocht', 'Mountainbiken in het bos', 'Mountain bike rit', 'Mountain-bike', 'Middagrit', 'Bootmtbtocht'].map((name) => type(name)))
      .toEqual([...Array(6).fill('mountainbiking'), 'cycling', 'cycling']);
    expect([type('MTB', 'E-bike-rit'), type('MTB', 'Hardloopsessie'), type('MTB', 'Gravelrit')]).toEqual(['cycling', 'road', 'cycling']);
  });

  it('uses the off-road tag only for an ordinary run or ride', () => {
    const kinds = ['Fietsrit', 'Hardloopsessie', 'E-bike-rit', 'Gravelrit', 'Wandeling'];
    expect(read(kinds.map((kind) => ({ kind, tags: 'offroad' }))).map(({ type, isOffroad }) => [type, isOffroad]))
      .toEqual([['mountainbiking', true], ['trail', true], ['cycling', false], ['cycling', false], ['walking', false]]);
  });

  it('recognizes the other rides on a bike that is mostly used for mountain biking', () => {
    const ride = (gear: string, name: string, tags = 'riding', kind = 'Fietsrit') => ({ kind, gear, name, tags, bike: '12.0' });
    const types = (rows: Row[]) => read(rows).map(({ type, isOffroad }) => [type, isOffroad]);
    const [mtb, bike] = [['mountainbiking', true], ['cycling', false]];
    expect(types([ride('A', 'x', 'riding|offroad'), ride('A', 'MTB'), ride('A', 'Middagrit'), ride('B', 'Middagrit')])).toEqual([mtb, mtb, mtb, bike]);
    // Exactly half is not enough.
    expect(types([ride('A', 'MTB'), ride('A', 'Middagrit')])).toEqual([mtb, bike]);
    // An e-bike ride counts, and stays what it is.
    expect(types([ride('A', 'MTB'), ride('A', 'MTB'), ride('A', 'x', '', 'E-bike-rit'), ride('A', 'Middagrit')])).toEqual([mtb, mtb, bike, bike]);
    expect(types([ride('A', 'MTB'), ride('A', 'MTB'), ride('A', 'MTB'), ride('A', 'x', '', 'E-bike-rit'), ride('A', 'Middagrit')])[4]).toEqual(mtb);
    // Without a bike, only the name tells it.
    expect(types([ride('', 'MTB'), ride('', 'MTB'), ride('', 'Middagrit')])[2]).toEqual(bike);
  });

  it('refuses another language, also when only the dates are', () => {
    expect(() => readActivities(csvOf([{}], ['Activity ID', 'Activity Date']))).toThrow('language');
    expect(() => readActivities('')).toThrow('language');
    expect(() => readActivities(csvOf([{ date: 'Dec 20, 2026, 8:00:00 AM' }]))).toThrow('language');
  });

  it('counts rows that cannot be an activity, and leaves out strange names of files', () => {
    const { activities, unreadable } = readActivities(csvOf([{ id: '1' }, { id: '../2' }, { id: '3', date: 'gisteren' }, { id: '1' }, { id: '4', media: '../../x.jpg|media/../y.jpg' }]));
    expect([activities.map(({ id }) => id), unreadable, activities[1]!.photos]).toEqual([['strava-1', 'strava-4'], 2, []]);
  });

  it('limits an impossible time and distance, so that an export can hold them', () => {
    expect(read([{ elapsed: '1e300', metres: '1e308' }])[0]).toMatchObject({ elapsedMs: 366 * 86_400_000, distanceM: 40_000_000 });
  });

  it('works with an empty export', () => { expect(readActivities(csvOf([]))).toEqual({ activities: [], unreadable: 0 }); });
});

const shape = (route: Route) => route.map((part) => [(part[0]!.t - START) / 1000, (part.at(-1)!.t - START) / 1000, part.length]);

describe.each([
  ['GPX', (parts: ReturnType<typeof points>[]) => readGpx(gpxOf(parts))],
  ['TCX', (parts: ReturnType<typeof points>[]) => readTcx(tcxOf(parts))],
  ['FIT', (parts: ReturnType<typeof points>[]) => readFit(fitOf(parts.map((list, i) => ({ points: list, stopped: i > 0 }))))],
])('a %s file', (_, readParts) => {
  it('gives the time, place and height of every point', () => {
    const [part] = readParts([points(0, 40)]);
    expect(part).toHaveLength(41);
    const { lat, lon, ...rest } = part![7]!;
    expect(rest).toEqual({ t: START + 7000, alt: null, mslAlt: 17, acc: null });
    expect(lat).toBeCloseTo(-45 + 21 / 111195, 6);
    expect(lon).toBeCloseTo(-30, 6);
  });

  it('starts a new part after a break, but not between laps', () => {
    expect(shape(readParts([points(0, 10), points(11, 20), points(50, 60)]))).toEqual([[0, 20, 21], [50, 60, 11]]);
  });

  it('starts a new part after a long time without points, and not after a short one', () => {
    expect(shape(readParts([[...points(0, 5), ...points(65, 70), ...points(300, 310)]]))).toEqual([[0, 70, 12], [300, 310, 11]]);
  });

  it('leaves out points that go back in time', () => {
    expect(shape(readParts([[...points(0, 5), ...points(3, 8)]]))).toEqual([[0, 8, 9]]);
  });

  it('is empty without points', () => { expect(readParts([[]])).toEqual([]); });
});

describe('a damaged or strange route', () => {
  it('leaves out points without a place', () => {
    const list = [{ seconds: 0, hasGps: false }, { seconds: 1 }, { seconds: 2, hasGps: false }, { seconds: 3 }];
    expect(shape(readTcx(tcxOf([list])))).toEqual([[1, 3, 2]]);
    expect(shape(readFit(fitOf([{ points: list }])))).toEqual([[1, 3, 2]]);
  });

  it('reads FIT in the other byte order, and with compressed times', () => {
    expect(shape(readFit(fitOf([{ points: points(0, 100) }], { isLittle: false })))).toEqual([[0, 100, 101]]);
    const [part] = readFit(fitOf([{ points: points(0, 100) }], { compressed: true }));
    expect([part!.length, part!.at(-1)!.t, part!.at(-1)!.mslAlt]).toEqual([101, START + 100_000, 110]);
  });

  it('refuses files that were cut off or are something else', () => {
    expect(() => readGpx(gpxOf([points(0, 9)]).slice(0, -20))).toThrow('damaged_route');
    expect(() => readTcx(gpxOf([points(0, 9)]))).toThrow('damaged_route');
    const fit = fitOf([{ points: points(0, 9) }]);
    for (const length of [0, 5, 12, 40, fit.length - 30]) expect(() => readFit(fit.slice(0, length))).toThrow('damaged_route');
    expect(() => readFit(new Uint8Array(200).fill(255))).toThrow('damaged_route');
  });

  it('ignores impossible places and times', () => {
    const point = (lat: string, lon: string, time: string) => `<trkpt lat="${lat}" lon="${lon}"><time>${time}</time></trkpt>`;
    const good = point('-45', '-30', '2026-12-20T08:00:00Z');
    const xml = `<gpx><trkseg>${point('0', '0', '2026-12-20T07:00:00Z')}${point('91', '0', '2026-12-20T07:00:00Z')}${point('x', '1', '2026-12-20T07:00:00Z')}${point('1', '1', 'x')}<trkpt lat="1" lon="1"/>${good}</trkseg></gpx>`;
    expect(shape(readGpx(xml))).toEqual([[0, 0, 1]]);
  });

  it('is quick with many points that have no content or no end', () => {
    const many = (point: string) => `<gpx><trkseg>${point.repeat(60_000)}</trkseg></gpx>`;
    const started = performance.now();
    expect(readGpx(many('<trkpt lat="1" lon="1"/>'))).toEqual([]);
    expect(readGpx(many('<trkpt '))).toEqual([]);
    expect(readTcx(`<TrainingCenterDatabase>${'<Trackpoint>'.repeat(60_000)}</TrainingCenterDatabase>`)).toEqual([]);
    // It was more than ten seconds when every point searched the rest of the file.
    expect(performance.now() - started).toBeLessThan(2000);
  });

  it('ignores a time far in the future, and keeps what follows', () => {
    // With a place that is possible, so that only the time can be the reason.
    const xml = gpxOf([points(0, 9)]).replace('2026-12-20T08:00:05Z', '2106-12-20T08:00:05Z');
    expect(xml).toContain('2106');
    expect(shape(readGpx(xml))).toEqual([[0, 9, 9]]);
  });

  it('stops at an endless number of points', () => {
    const list = Array.from({ length: 500_001 }, (_, i) => `<trkpt lat="-45" lon="-30"><time>${1970 + i}</time></trkpt>`);
    // Years as times: short enough to make, and each one later than the last.
    const xml = `<gpx>${list.map((point, i) => point.replace(/<time>.*<\/time>/, `<time>${new Date(START + i * 1000).toISOString()}</time>`)).join('')}</gpx>`;
    expect(() => readGpx(xml)).toThrow('damaged_route');
  });
});

describe('what will be imported', () => {
  const summary = (over: Partial<RunSummary>): RunSummary => ({
    ...newRun(), status: 'finished', endedAt: null, elapsedMs: 0, distanceM: 0, movingS: null, pointCount: 0, name: null, description: null, labels: [], ...over,
  } as RunSummary);
  const phone = (over: Partial<Phone> = {}): Phone => {
    let made = 0;
    return { runs: [], gear: [], labels: [], labelOf: (tag) => tag, newId: () => `new-${++made}`, now: 5, ...over };
  };
  const found = (rows: Row[], over: Partial<Phone> = {}) => compare({ activities: read(rows), unreadable: 0 }, phone(over));

  it('skips what was imported, and what Draf recorded at the same time', () => {
    const at = (from: number, minutes: number, id = 'run-1') => summary({ id, startedAt: START + from * 60_000, endedAt: START + (from + minutes) * 60_000 });
    const same = (run: RunSummary) => { const { same: count, before } = found([{ id: '1', elapsed: '3600' }], { runs: [run] }); return [count, before]; };
    expect(same(at(0, 60))).toEqual([1, 0]);
    expect(same(at(29, 60))).toEqual([1, 0]);
    expect(same(at(31, 60))).toEqual([0, 0]);
    // A short one within a long one.
    expect(same(at(10, 5))).toEqual([1, 0]);
    expect(same(at(60, 60))).toEqual([0, 0]);
    expect(same(at(500, 60, 'strava-1'))).toEqual([0, 1]);
    // Two activities of Strava can overlap.
    expect(same(at(0, 60, 'strava-2'))).toEqual([0, 0]);
  });

  it('uses gear with exactly the same name, and makes the rest', () => {
    const gear = { id: 'g', kind: 'bike', name: 'Merk Model', startKm: 100, isHidden: true, changedAt: 1, count: 3, distanceM: 9 } as GearInfo;
    const { gear: result } = found([{ gear: 'Merk Model' }, { gear: 'merk model' }], { gear: [gear] });
    expect([...result.values()]).toEqual([
      { isNew: false, gear: { id: 'g', kind: 'bike', name: 'Merk Model', startKm: 100, isHidden: true, changedAt: 1 } },
      { isNew: true, gear: { id: 'new-1', kind: 'shoes', name: 'merk model', startKm: 0, isHidden: false, changedAt: 5 } },
    ]);
  });

  it('makes a bike a mountain bike when more than half of its rides are', () => {
    const rides = (offroad: number, road: number) => [...Array(offroad).fill('riding|offroad'), ...Array(road).fill('riding')]
      .map((tags: string) => ({ kind: 'Fietsrit', gear: 'Fiets', bike: '12.0', tags }));
    const kind = (rows: Row[]) => rowsOf(found(rows), EVERYTHING).gear[0]!.gear.kind;
    expect([kind(rides(2, 1)), kind(rides(1, 1)), kind(rides(0, 1))]).toEqual(['mountainbike', 'bike', 'bike']);
  });

  it('leaves out what was turned off, and counts gear and labels only of the chosen types', () => {
    const rows = [{ gear: 'A', tags: 'race|commute' }, { gear: 'A', tags: 'race' }, { kind: 'Zwemmen', tags: 'winter' }, { tags: 'offroad' }];
    const result = found(rows, { labels: ['Race'] });
    const all = rowsOf(result, EVERYTHING);
    expect(all.types.map(({ key, type, count }) => [key, type, count])).toEqual([['Hardloopsessie', 'road', 2], ['Zwemmen', 'swimming', 1], ['Hardloopsessie|offroad', 'trail', 1]]);
    expect(all.gear.map(({ key, count }) => [key, count])).toEqual([['A', 2]]);
    expect(all.labels.map(({ key, isNew, count }) => [key, isNew, count])).toEqual([['race', false, 2], ['commute', true, 1], ['winter', true, 1]]);

    const off = { ...EVERYTHING, types: new Set(['Hardloopsessie']) };
    expect(rowsOf(result, off).types).toEqual(all.types);
    expect([rowsOf(result, off).gear, rowsOf(result, off).labels.map(({ key }) => key)]).toEqual([[], ['winter']]);
    expect(choose(result, off).map(({ activity }) => activity.type)).toEqual(['swimming', 'trail']);

    const without = choose(result, { ...EVERYTHING, gear: new Set(['A']), labels: new Set([labelKey('race')]) });
    expect(without.map(({ gear, labels }) => [gear, labels])).toEqual([[null, ['commute']], [null, []], [null, ['winter']], [null, []]]);
  });

  it('uses the type that was chosen, also for the kind of new gear', () => {
    const ride = { kind: 'Fietsrit', gear: 'Fiets', bike: '12.0' };
    const result = found([ride, ride, { kind: 'Zwemmen' }, { ...ride, kind: 'E-bike-rit' }]);
    expect(rowsOf(result, EVERYTHING).gear[0]!.gear.kind).toBe('bike');
    const choices = { ...EVERYTHING, typeOf: new Map([['Fietsrit', 'mountainbiking'], ['Zwemmen', 'other']] as const) };
    expect(rowsOf(result, choices).types.map(({ key, type, isOffroad }) => [key, type, isOffroad]))
      .toEqual([['Fietsrit', 'mountainbiking', false], ['Zwemmen', 'other', false], ['E-bike-rit', 'cycling', false]]);
    expect(rowsOf(result, choices).gear[0]!.gear.kind).toBe('mountainbike');
    const chosen = choose(result, choices);
    expect(chosen.map(({ activity, gear }) => [activity.type, gear?.kind])).toEqual([
      ['mountainbiking', 'mountainbike'], ['mountainbiking', 'mountainbike'], ['other', undefined], ['cycling', 'mountainbike'],
    ]);
    // One piece, and not one per activity.
    expect(new Set(chosen.flatMap(({ gear }) => gear?.id ?? [])).size).toBe(1);
  });

  it('does not change the kind of gear that is on the phone', () => {
    const gear = { id: 'g', kind: 'bike', name: 'Fiets', startKm: 0, isHidden: false, changedAt: 1, count: 0, distanceM: 0 } as GearInfo;
    const result = found([{ kind: 'Fietsrit', gear: 'Fiets', bike: '12.0', name: 'MTB' }], { gear: [gear] });
    expect(choose(result, EVERYTHING)[0]!.gear!.kind).toBe('bike');
  });

  it('gives an activity at most three labels', () => {
    expect(choose(found([{ tags: 'a|b|c|d' }]), EVERYTHING)[0]!.labels).toHaveLength(3);
  });

  it('estimates the storage by format, and never more than a small photo', () => {
    const rows = [{ file: 'activities/1.tcx.gz' }, { file: 'activities/2.gpx', media: 'media/a.jpg|media/b.jpg' }, {}];
    const sizes: Record<string, number> = { 'activities/1.tcx.gz': 1000, 'activities/2.gpx': 2000, 'media/a.jpg': 9_000_000, 'media/b.jpg': 5 };
    expect(spaceFor(choose(found(rows), EVERYTHING), (name) => sizes[name] ?? 0)).toBe(6500 + 2000 + 700_000 + 5);
  });
});
