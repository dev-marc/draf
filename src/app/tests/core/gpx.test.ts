import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { gpxFileName, writeGpx } from '../../src/core/gpx';
import type { Fix, RunData } from '../../src/core/types';
import { build, INPUT, OUTPUT } from '../golden/generate.mjs';
import { fixAt, runData, T0 } from '../support/fixtures';
import { child, childrenOf, parseXml } from '../support/xml';

const data = (...segments: Fix[][]) => runData('finished', segments.map((fixes) => ({
  startedAt: T0, endedAt: T0 + 1000, fixes })));
const parse = (d: RunData, name = 'Test', keywords: string[] = []) => parseXml(writeGpx(d, name, keywords));
const segmentsOf = (d: RunData) => childrenOf(child(parse(d), 'trk'), 'trkseg');
const pointOf = (over: Partial<Fix>) => child(segmentsOf(data([fixAt(0, 0, over)]))[0]!, 'trkpt');
const nameOf = (name: string) => child(child(parse(data([fixAt(0, 0)]), name), 'trk'), 'name').text;

describe('golden file', () => {
  const golden = readFileSync(OUTPUT, 'utf8').replaceAll('\r\n', '\n');
  const input = JSON.parse(readFileSync(INPUT, 'utf8')) as RunData & { name: string };
  input.run.description = null;

  it('is what the generator makes of the input', () => expect(golden).toBe(build(input)));

  it('has the same content as writeGpx', () => {
    expect(parseXml(writeGpx(input, input.name, []))).toEqual(parseXml(golden));
  });
});

describe('structure', () => {
  it('is GPX 1.1 in UTF-8 by Draf', () => {
    const text = writeGpx(data([fixAt(0, 0)]), 'Test', []);
    expect(text).toMatch(/^<\?xml version="1\.0" encoding="UTF-8"\?>/i);
    expect(parseXml(text)).toMatchObject({
      name: 'gpx', attrs: { version: '1.1', creator: 'Draf', xmlns: 'http://www.topografix.com/GPX/1/1' },
    });
  });

  it('has the description after the name, with its lines, and only when there is one', () => {
    const run = data([fixAt(0, 0)]);
    run.run.description = 'Rain & <wind>\nWith Kim';
    const trk = child(parse(run), 'trk');
    expect(trk.children.map((c) => c.name)).toEqual(['name', 'desc', 'type', 'trkseg']);
    expect(child(trk, 'desc').text).toBe('Rain & <wind>\nWith Kim');
  });

  it('has the labels as keywords after the time, and only when there are any', () => {
    const run = data([fixAt(0, 0)]);
    const metadata = (labels: string[]) => child(parse(run, 'Test', labels), 'metadata').children.map(({ name, text }) => [name, text]);
    expect(metadata(['Wedstrijd', 'Rock & <roll>'])).toEqual([['time', '2026-12-23T13:05:01.000Z'], ['keywords', 'Wedstrijd, Rock & <roll>']]);
    expect(metadata([])).toHaveLength(1);
  });

  it('puts elements in the order the GPX schema requires', () => {
    const gpx = parse(data([fixAt(0, 0)], [fixAt(9000, 0)]));
    expect(gpx.children.map((c) => c.name)).toEqual(['metadata', 'trk']);
    expect(child(child(gpx, 'metadata'), 'time').text).toBe('2026-12-23T13:05:01.000Z');
    const trk = child(gpx, 'trk');
    expect(trk.children.map((c) => c.name)).toEqual(['name', 'type', 'trkseg', 'trkseg']);
    expect(child(trk, 'type').text).toBe('running');
    expect(child(trk.children[2]!, 'trkpt').children.map((c) => c.name)).toEqual(['ele', 'time']);
  });

  it('keeps every segment and point apart and in order', () => {
    const segments = segmentsOf(data([fixAt(0, 0), fixAt(1000, 3)], [fixAt(9000, 50)]));
    expect(segments.map((s) => s.children.map((p) => child(p, 'time').text))).toEqual([
      ['2026-12-23T13:05:01.000Z', '2026-12-23T13:05:02.000Z'], ['2026-12-23T13:05:10.000Z'],
    ]);
  });

  it('leaves out inaccurate fixes, and segments that have nothing left', () => {
    const segments = segmentsOf(data(
      [], [fixAt(0, 0, { acc: 30 }), fixAt(1, 0, { acc: 30.1 }), fixAt(2, 0, { acc: null })], [fixAt(9, 0, { acc: 99 })]));
    expect(segments.map((s) => s.children.length)).toEqual([2]);
  });

  it('stays well formed without any point', () => expect(segmentsOf(data([]))).toEqual([]));

  it('writes nothing but position, height and time for a point', () => {
    const point = pointOf({});
    expect(Object.keys(point.attrs).sort()).toEqual(['lat', 'lon']);
    expect(writeGpx(data([fixAt(0, 0)]), 'Test', [])).not.toMatch(/run-1|Kolkata|52\.5/);
  });
});

describe('numbers', () => {
  it.each([
    [1e-7, -4e-7, '0.0000001', '-0.0000004'],
    [-45.12345678, 179.99999994, '-45.1234568', '179.9999999'],
    [5, -120, '5.0000000', '-120.0000000'],
  ])('writes %d, %d with 7 decimals and no exponent', (lat, lon, latText, lonText) => {
    expect(pointOf({ lat, lon }).attrs).toEqual({ lat: latText, lon: lonText });
  });

  it.each([[0, '0.0'], [-3.27, '-3.3'], [1234.56, '1234.6']])('writes height %d as %s', (mslAlt, text) =>
    expect(child(pointOf({ mslAlt }), 'ele').text).toBe(text));

  it('leaves out the height when only the ellipsoid height is known', () => {
    expect(pointOf({ mslAlt: null, alt: 45 }).children.map((c) => c.name)).toEqual(['time']);
  });

  it('keeps milliseconds', () =>
    expect(child(pointOf({ t: T0 + 7 }), 'time').text).toBe('2026-12-23T13:05:01.007Z'));
});

describe('name', () => {
  it.each([`& < > " '`, '&amp; <![CDATA[x]]> </name>', 'één 🏃 \u4e16'])('survives: %s', (name) =>
    expect(nameOf(name)).toBe(name));

  it('escapes all five special characters', () =>
    expect(writeGpx(data([]), `a"b'c`, [])).not.toMatch(/a"b|b'c/));

  it('drops control characters, U+FFFE and lone surrogates, not real pairs', () =>
    expect(nameOf('a\u0000b\u0008c\u001fd\ufffee\uffff\ud800f\udc00g\ud83c\udfc3')).toBe('abcdefg🏃'));
});

describe('gpxFileName', () => {
  it.each([
    [Date.UTC(2026, 11, 23, 13, 5, 1), 60, 'draf-2026-12-23-140501.gpx'],
    [Date.UTC(2026, 11, 31, 20, 0, 9), 330, 'draf-2027-01-01-013009.gpx'],
    [Date.UTC(2026, 2, 1, 2, 15, 0), -210, 'draf-2026-02-28-224500.gpx'],
  ])('uses the start time where the run was made (%d, %d)', (startedAt, offset, name) =>
    expect(gpxFileName(startedAt, offset)).toBe(name));
});

describe('keywords', () => {
  const metadataOf = (keywords: string[]) => child(parse(data([fixAt(0, 0)]), 'Test', keywords), 'metadata');

  it('come after the time, with commas, and are not there without any', () => {
    expect(metadataOf(['Race', 'Tom & <Jerry>']).children.map(({ name, text }) => [name, text]).slice(1)).toEqual([['keywords', 'Race, Tom & <Jerry>']]);
    expect(metadataOf([]).children.map(({ name }) => name)).toEqual(['time']);
  });
});
