// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { analyzeGpx, type FileAnalysis } from './analyzeFile';
import { AnalyzeError } from './errors';

// Results of the C# analysis that this one replaced. See tests/fixtures/README.md.
const files = import.meta.glob<string>('../../../../tests/fixtures/synthetic/*.gpx', {
  query: '?raw', import: 'default', eager: true,
});
const saved = import.meta.glob<string>('../../../../tests/fixtures/reference/*.json', {
  query: '?raw', import: 'default', eager: true,
});
const json = (name: string) => JSON.parse(saved[`../../../../tests/fixtures/reference/${name}.json`]!);
const bytes = (text: string) => new TextEncoder().encode(text);

type Expected = Record<string, unknown> & { error?: string; points: (number | null)[][]; splits: object[] };

/** The points as in the reference files: t, distance, latitude, longitude, elevation, pace, segment. */
const rowsOf = (result: FileAnalysis) =>
  result.points.map((p) => [p.t, p.distanceM, p.lat, p.lon, p.ele, p.paceSPerKm, p.segment]);

function resultOf(bytes: Uint8Array): object {
  try {
    const result = analyzeGpx(bytes);
    return { ...result, points: rowsOf(result) };
  } catch (error) {
    if (!(error instanceof AnalyzeError)) throw error;
    return { error: error.code };
  }
}

const EXACT = new Set(['name', 'startedAt', 'pointCount', 'droppedPointCount', 'index']);
/** Latitude, longitude and segment. */
const EXACT_COLUMNS = new Set([2, 3, 6]);

/** Lists every difference: numbers may be 0.1 apart, unless they are counts, places or times of day. */
function differences(actual: unknown, expected: unknown, path = '', exact = false): string[] {
  if (typeof expected === 'number' && typeof actual === 'number') {
    const isSame = exact ? actual === expected : Math.abs(actual - expected) <= 0.1 + 1e-9;
    return isSame ? [] : [`${path}: ${actual} instead of ${expected}`];
  }
  if (expected === null || typeof expected !== 'object' || actual === null || typeof actual !== 'object') {
    return actual === expected ? [] : [`${path}: ${actual} instead of ${expected}`];
  }
  const keys = new Set([...Object.keys(expected), ...Object.keys(actual)]);
  const isPoint = /^\.points\.\d+$/.test(path);
  return [...keys].flatMap((key) =>
    differences(
      (actual as Record<string, unknown>)[key],
      (expected as Record<string, unknown>)[key],
      `${path}.${key}`,
      isPoint ? EXACT_COLUMNS.has(Number(key)) : EXACT.has(key),
    ),
  );
}

const CODES: Record<string, string> = {
  TooLarge: 'too_large', InvalidGpx: 'invalid_gpx', NoTimestamps: 'no_timestamps', NoPoints: 'no_points',
};
const expectedOf = (saved: Expected) => (saved.error ? { error: CODES[saved.error] } : saved);

describe('gives the same results as the C# analysis', () => {
  it('covers all files', () => expect(Object.keys(files).length).toBeGreaterThanOrEqual(10));

  it.each(Object.entries(files).map(([path, text]) => [/([\w-]+)\.gpx$/.exec(path)![1]!, text]))('%s', (name, text) => {
    expect(differences(resultOf(bytes(text)), expectedOf(json(name)))).toEqual([]);
  });

  const cases = json('cases') as Record<string, string>;
  const expected = json('cases.expected') as Record<string, Expected>;

  it.each(Object.keys(cases))('%s', (name) => {
    expect(differences(resultOf(bytes(cases[name]!)), expectedOf(expected[name]!))).toEqual([]);
  });
});

describe('the comparison itself', () => {
  const expected = json('two-segments') as Expected;
  const change = (edit: (copy: Expected) => void) => {
    const copy = structuredClone(expected);
    edit(copy);
    return differences(copy, expected);
  };

  it('accepts 0.1 and refuses 0.2', () => {
    expect(change((c) => { c.distanceM = (c.distanceM as number) + 0.1; })).toEqual([]);
    expect(change((c) => { c.distanceM = (c.distanceM as number) + 0.2; })).toHaveLength(1);
    expect(change((c) => { c.points[9]![1]! += 0.2; })).toHaveLength(1);
  });

  it('refuses any difference in counts, segments and missing values', () => {
    expect(change((c) => { c.pointCount = (c.pointCount as number) + 0.1; })).toHaveLength(1);
    expect(change((c) => { c.points[9]![6]! += 0.1; })).toHaveLength(1);
    expect(change((c) => { c.elevationGainM = 0; })).toHaveLength(1);
    expect(change((c) => { c.splits.pop(); })).toHaveLength(1);
    expect(change((c) => { c.points.pop(); })).toHaveLength(1);
  });
});
