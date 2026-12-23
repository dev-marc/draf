import { afterEach, describe, expect, it, vi } from 'vitest';
import { MAX_BYTES, analyze, type Point } from './api';
import { formatDuration, formatPace, formatStart } from './format';
import { projectRoute } from './route';
import { elevationDomain, paceDomain, toChartRows } from './series';

const point = (distanceM: number, segment = 0, extra: Partial<Point> = {}): Point => ({
  t: distanceM, distanceM, lat: 51.5, lon: 4.6 + distanceM / 1e5, ele: 5, paceSPerKm: 300, segment, ...extra,
});

describe('format', () => {
  it('formats durations and pace with carry', () => {
    expect(formatDuration(3661)).toBe('1:01:01');
    expect(formatPace(299.6)).toBe('5:00');
    expect(formatPace(null)).toBe('–');
  });
  it('shows the start in the run time zone', () => {
    expect(formatStart('2026-06-01T17:00:00Z', 'Europe/Amsterdam', 'nl')).toContain('19:00');
  });
});

describe('chart rows and route', () => {
  it('leaves a gap between segments', () => {
    const rows = toChartRows([point(0), point(10), point(20, 1), point(30, 1)]);
    expect(rows.map((r) => r.pace)).toEqual([300, 300, null, 300, 300]);
  });
  it('downsamples large tracks and keeps the last point', () => {
    const rows = toChartRows(Array.from({ length: 10001 }, (_, i) => point(i)));
    expect(rows.length).toBeLessThanOrEqual(500);
    expect(rows[rows.length - 1]!.km).toBeCloseTo(10, 1);
  });
  it('keeps a standstill from stretching the pace axis', () => {
    const rows = Array.from({ length: 100 }, (_, i) => ({ km: i, pace: i === 99 ? 5000 : 300, ele: null }));
    expect(paceDomain(rows)).toEqual([270, 330]);
    expect(paceDomain([])).toBeNull();
  });
  it('gives a flat run a 20 m elevation range', () => {
    expect(elevationDomain([{ km: 0, pace: null, ele: 5 }])).toEqual([0, 20]);
    expect(elevationDomain([{ km: 0, pace: null, ele: null }])).toBeNull();
  });
  it('draws north up, one line per segment', () => {
    const route = projectRoute([point(0, 0, { lat: 51.5 }), point(100, 1, { lat: 51.6 })]);
    expect(route?.lines).toHaveLength(2);
    expect(route!.finish[1]).toBeLessThan(route!.start[1]);
    expect(projectRoute([point(0), point(0)])).toBeNull();
  });
});

describe('analyze', () => {
  afterEach(() => vi.unstubAllGlobals());
  const respond = (status: number, body: string) =>
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(body, { status })));

  it('posts the raw file with content type and time zone', async () => {
    respond(200, '{"points":[],"splits":[]}');
    const file = new Blob(['<gpx/>']);
    await analyze(file);
    const [url, init] = vi.mocked(fetch).mock.calls[0]!;
    expect(url).toMatch(/^\/api\/v1\/analyze\?timeZone=.+/);
    expect(init).toMatchObject({ method: 'POST', body: file, headers: { 'Content-Type': 'application/gpx+xml' } });
  });

  it.each([
    [422, '{"code":"no_timestamps"}', 'no_timestamps'],
    [413, '', 'too_large'],
    [415, '', 'unsupported_type'],
    [502, '', 'network'],
    [500, 'oops', 'unknown'],
    [200, 'not json', 'unknown'],
  ])('maps %i %s to %s', async (status, body, code) => {
    respond(status, body);
    await expect(analyze(new Blob(['x']))).rejects.toMatchObject({ code });
  });

  it('rejects oversized files without a request', async () => {
    respond(200, '{}');
    await expect(analyze({ size: MAX_BYTES + 1 } as Blob)).rejects.toMatchObject({ code: 'too_large' });
    expect(fetch).not.toHaveBeenCalled();
  });
});
