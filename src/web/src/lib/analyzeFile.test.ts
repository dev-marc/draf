// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { analyzeRun } from '../../../app/src/core/runAnalysis';
import { writeGpx } from '../../../app/src/core/gpx';
import type { Fix, RunData } from '../../../app/src/core/types';
import { analyzeFile, analyzeGpx } from './analyzeFile';
import { LIMITS, parseGpx, parseTime } from './gpx';

const bytes = (text: string) => new TextEncoder().encode(text);
const files = import.meta.glob<string>('../../../../tests/fixtures/synthetic/*.gpx', {
  query: '?raw', import: 'default', eager: true,
});
const fixture = (name: string) => bytes(files[`../../../../tests/fixtures/synthetic/${name}.gpx`]!);
const gpx = (points: string) => `<gpx><trk><trkseg>${points}</trkseg></trk></gpx>`;
const trkpt = (lat: number, second: number) =>
  `<trkpt lat="${lat.toFixed(8)}" lon="0"><time>${new Date(Date.UTC(2026, 0, 1, 9, 0, second)).toISOString()}</time></trkpt>`;
const run = (points: string) => analyzeGpx(bytes(gpx(points)));

function near(actual: number | null, expected: number, tolerance: number): void {
  expect(actual).not.toBeNull();
  expect(Math.abs(actual! - expected)).toBeLessThanOrEqual(tolerance);
}

// Ported from the C# tests.
describe('analysis', () => {
  it('has exact distance, time, pace, splits and elevation for a straight climb', () => {
    const result = analyzeGpx(fixture('straight-climb'));
    expect(result.name).toBe('Synthetic climb');
    expect(result.startedAt).toBe(Date.UTC(2026, 0, 1, 9));
    near(result.distanceM, 2400, 12);
    near(result.elapsedS, 800, 1);
    near(result.movingS, 800, 1);
    near(result.movingPaceSPerKm, 333.3, 2);
    near(result.elevationGainM, 50, 2);
    near(result.elevationLossM, 30, 2);
    expect([result.pointCount, result.droppedPointCount]).toEqual([801, 0]);
    expect(result.splits.map((s) => s.index)).toEqual([1, 2, 3]);
    near(result.splits[0]!.distanceM, 1000, 0.5);
    near(result.splits[0]!.durationS, 333.3, 1);
    near(result.splits[2]!.distanceM, 400, 2);
    near(result.splits[2]!.durationS, 133.3, 1);
    near(result.splits.reduce((sum, s) => sum + s.elevationGainM!, 0), result.elevationGainM!, 0.3);
    near(result.points[400]!.paceSPerKm, 333.3, 2);
  });

  it('does not bridge segments', () => {
    const result = analyzeGpx(fixture('two-segments'));
    near(result.distanceM, 1800, 9);
    near(result.elapsedS, 720, 1);
    near(result.movingS, 600, 1);
    near(result.elapsedPaceSPerKm, 400, 2);
    expect([...new Set(result.points.map((p) => p.segment))]).toEqual([0, 1]);
    expect([result.elevationGainM, result.elevationLossM]).toEqual([null, null]);
    expect(result.splits.every((s) => s.elevationGainM === null)).toBe(true);
  });

  it('does not count jitter while standing still', () => {
    const result = analyzeGpx(fixture('standstill'));
    near(result.distanceM, 600, 3);
    near(result.elapsedS, 260, 1);
    near(result.movingS, 200, 1);
  });

  it('drops spikes, duplicates and bad coordinates', () => {
    const result = analyzeGpx(fixture('spike'));
    near(result.distanceM, 600, 3);
    expect([result.pointCount, result.droppedPointCount]).toEqual([200, 3]);
    expect(result.points.every((p) => p.segment === 0)).toBe(true);
  });

  it('drops a bad first fix', () => {
    const result = run(trkpt(0.01, 0) + Array.from({ length: 20 }, (_, i) => trkpt((i + 1) * 0.00003, i + 1)).join(''));
    expect(result.droppedPointCount).toBe(1);
    near(result.distanceM, 63.4, 1);
  });

  it('starts a new segment after a lasting jump, without adding distance', () => {
    const result = run(Array.from({ length: 20 }, (_, i) => trkpt((i < 10 ? 0 : 0.01) + i * 0.00003, i)).join(''));
    expect(result.droppedPointCount).toBe(0);
    expect(result.points.at(-1)!.segment).toBe(1);
    near(result.distanceM, 60, 1);
  });

  it('gives a single point no pace', () => {
    const result = run(trkpt(0, 0));
    expect(result).toMatchObject({ distanceM: 0, movingPaceSPerKm: null, elapsedPaceSPerKm: null, splits: [] });
  });

  it.each([[2_100_000, 179], [200_000, 17], [2_678_400, 0.001]])(
    'refuses implausible totals (%d s and %d degrees per step)', (seconds, lon) => {
      const points = Array.from({ length: 200 }, (_, i) =>
        `<trkpt lat="0" lon="${(i % 2) * lon}"><time>${new Date(Date.UTC(1000, 0, 1) + i * seconds * 1000).toISOString()}</time></trkpt>`);
      expect(() => run(points.join(''))).toThrow('invalid_gpx');
    });

  it('accepts an ultra with a long pause', () => {
    const points = Array.from({ length: 1001 }, (_, i) =>
      trkpt(i * 0.0026979648, i * 100 + (i > 500 ? 36_000 : 0)));
    const result = run(points.join(''));
    near(result.distanceM, 299_700, 100); // the step across the pause is not moving
    near(result.elapsedS, 136_000, 1);
    expect(result.splits).toHaveLength(300);
  });
});

describe('reading a file', () => {
  it('limits bytes, points and segments', () => {
    const text = gpx(trkpt(0, 0) + trkpt(0.00001, 1));
    const two = `<gpx><trk><trkseg>${trkpt(0, 0)}</trkseg><trkseg>${trkpt(0, 1)}</trkseg></trk></gpx>`;
    expect(() => analyzeGpx(bytes(text), { ...LIMITS, maxBytes: 50 })).toThrow('too_large');
    expect(() => analyzeGpx(bytes(text), { ...LIMITS, maxPoints: 1 })).toThrow('too_large');
    expect(() => analyzeGpx(bytes(two), { ...LIMITS, maxSegments: 1 })).toThrow('too_large');
    expect(analyzeGpx(bytes(two), { ...LIMITS, maxPoints: 2, maxSegments: 2 }).pointCount).toBe(2);
  });

  it('refuses a file that is too large without reading it', async () => {
    const file = { size: LIMITS.maxBytes + 1, arrayBuffer: () => { throw new Error('read'); } };
    await expect(analyzeFile(file as unknown as Blob)).rejects.toThrow('too_large');
  });

  it('uses the first track name when there are more', () => {
    const track = (name: string) => `<trk><name>${name}</name></trk>`;
    expect(parseGpx(`<gpx>${track('One')}${track('Two')}</gpx>`).name).toBe('One');
  });

  it('reads the encoding that the file names, and refuses broken text', () => {
    const latin1 = Uint8Array.from('<?xml version="1.0" encoding="ISO-8859-1"?><gpx><trk><name>\xe9\xe9n</name>' +
      `<trkseg>${trkpt(0, 0)}</trkseg></trk></gpx>`, (c) => c.charCodeAt(0));
    expect(analyzeGpx(latin1).name).toBe('één');
    const utf16 = Uint8Array.from([0xff, 0xfe, ...[...gpx(trkpt(0, 0))].flatMap((c) => [c.charCodeAt(0), 0])]);
    expect(analyzeGpx(utf16).pointCount).toBe(1);
    expect(analyzeGpx(Uint8Array.from([0xef, 0xbb, 0xbf, ...bytes(gpx(trkpt(0, 0)))])).pointCount).toBe(1);
    expect(() => analyzeGpx(Uint8Array.from([...bytes('<gpx>'), 0xff, ...bytes('</gpx>')]))).toThrow('invalid_gpx');
  });

  it('reads a time without a zone as UTC, whatever the browser uses', () => {
    expect(parseTime('2026-06-01T09:00:00')).toBe(Date.UTC(2026, 5, 1, 9));
  });
});

describe('a run in the app', () => {
  // Hills, inaccurate points, a height out of range, a stop and a pause, with more decimals than a GPX file has.
  const T0 = Date.UTC(2026, 11, 23, 13, 5, 1);
  const fix = (s: number, metres: number, over: Partial<Fix> = {}): Fix => ({
    t: T0 + s * 1000 + 7, lat: -45 + metres / 111195 + Math.sin(s * 7) / 90_000, lon: -30 + Math.sin(s * 3) / 70_000,
    alt: 50, mslAlt: 20 + 9 * Math.sin(s / 60) + Math.sin(s * 5) / 3, acc: 5, ...over,
  });
  const data: RunData = {
    run: {
      id: 'a', type: 'road', status: 'finished', startedAt: T0, endedAt: T0 + 2_000_000, utcOffsetMin: 60, timeZone: 'Europe/Amsterdam',
      elapsedMs: 1_400_000, distanceM: 0, movingS: null, name: null, description: null, labels: [], gear: null, pointCount: 0,
    },
    segments: [
      { seq: 0, startedAt: T0, endedAt: T0 + 800_000, fixes: Array.from({ length: 800 }, (_, s) =>
        fix(s, Math.min(s, 500) * 3.1 + Math.max(0, s - 560) * 3.1,
          s % 97 === 0 ? { acc: 80, lat: -44 } : s % 101 === 0 ? { mslAlt: 12_000 } : {})) },
      { seq: 1, startedAt: T0 + 850_000, endedAt: T0 + 860_000, fixes: [fix(855, 2400, { acc: 200 })] },
      { seq: 2, startedAt: T0 + 1_300_000, endedAt: T0 + 1_900_000, fixes: Array.from({ length: 600 }, (_, s) =>
        fix(1300 + s, 2600 + s * 2.9)) },
    ],
  };

  it('gives the same result as its exported GPX file', () => {
    const { name, droppedPointCount: _, ...exported } = analyzeGpx(bytes(writeGpx(data, 'Activity', [])));
    const stored = analyzeRun(data)!;
    expect(name).toBe('Activity');
    expect(stored).toEqual(exported);
    expect(stored.distanceM).toBeGreaterThan(3500);
    expect(stored.elevationGainM).toBeGreaterThan(20);
    expect(new Set(stored.points.map((p) => p.segment)).size).toBe(2);
  });

  it('has no analysis without usable points', () => {
    expect(analyzeRun({ ...data, segments: [data.segments[1]!] })).toBeNull();
    expect(analyzeRun({ ...data, segments: [] })).toBeNull();
  });
});
