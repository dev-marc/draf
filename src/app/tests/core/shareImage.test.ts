import { describe, expect, it } from 'vitest';
import type { RoutePoint } from '../../src/core/analysis/route';
import { backgroundSize, MAP_SIZE, placeRoute } from '../../src/core/shareImage';

const point = (lat: number, lon: number, segment = 0): RoutePoint => ({ lat, lon, segment });
const places = (line: string) => line.split(' ').map((place) => place.split(',').map(Number) as [number, number]);

describe.each([1, 2.625, 3])('with %f pixels in a unit', (density) => {
  it('puts the route in the middle, as large as fits, with north up', () => {
    const { lines, start, finish, zoom } = placeRoute([point(-45, 10), point(-44.95, 10.02), point(-44.9, 10)], density)!;
    const [a, , c] = places(lines[0]!);
    expect([a![1], c![1]]).toEqual([MAP_SIZE - 150, 150]);
    expect([start, finish]).toEqual([{ x: a![0], y: a![1] }, { x: c![0], y: c![1] }]);
    const xs = places(lines[0]!).map(([x]) => x);
    expect((Math.min(...xs) + Math.max(...xs)) / 2).toBeCloseTo(MAP_SIZE / 2, 0);
    expect(zoom).toBeLessThan(17);
  });

  it('draws points where the map library does', () => {
    // At this zoom the world is 512 * 2^zoom units wide. Along a parallel, that is linear.
    const { center, zoom, lines } = placeRoute([point(52, 4), point(52.01, 4.05)], density)!;
    const [x] = places(lines[0]!)[0]!;
    expect(x).toBeCloseTo(MAP_SIZE / 2 + ((4 - center[0]) / 360) * 512 * 2 ** zoom * density, 0);
    expect(center[1]).toBeGreaterThan(52);
    expect(center[1]).toBeLessThan(52.01);
  });

  it('has a background that covers the map', () => {
    const { units, pixels } = backgroundSize(density);
    expect([Number.isInteger(units), pixels >= MAP_SIZE, pixels - MAP_SIZE < density]).toEqual([true, true, true]);
  });
});

it('does not zoom in endlessly on a short route', () => {
  const { zoom, lines } = placeRoute([point(52, 4), point(52.00001, 4)], 3)!;
  expect(zoom).toBe(17);
  expect(places(lines[0]!).flat().every((n) => Math.abs(n - MAP_SIZE / 2) < 20)).toBe(true);
});

it('never draws a line across a pause', () =>
  expect(placeRoute([point(52, 4), point(52.01, 4), point(52.02, 4, 1), point(52.03, 4, 1)], 3)!.lines).toHaveLength(2));

it('has no map without a line', () => {
  expect(placeRoute([], 3)).toBeNull();
  expect(placeRoute([point(52, 4), point(52, 4)], 3)).toBeNull();
});
