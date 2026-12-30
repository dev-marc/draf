import { describe, expect, it } from 'vitest';
import type { RoutePoint } from '../../src/core/analysis/route';
import { backgroundSize, displayWidth, fitText, placeRoute as place, readingWidth, textWidth, thinLine, wrapText, type Box } from '../../src/core/shareImage';

const BOX = { width: 1080, height: 700 };

const placeRoute = (points: RoutePoint[], density: number, box: Box, padding = 90) => place(points, density, box, padding);
const point = (lat: number, lon: number, segment = 0): RoutePoint => ({ lat, lon, segment });
const places = (line: string) => line.split(' ').map((place) => place.split(',').map(Number) as [number, number]);

describe.each([1, 2.625, 3])('with %f pixels in a unit', (density) => {
  it('puts the route in the middle, as large as fits, with north up', () => {
    const { lines, start, finish, zoom } = placeRoute([point(-45, 10), point(-44.95, 10.02), point(-44.9, 10)], density, BOX)!;
    const [a, , c] = places(lines[0]!);
    expect([a![1], c![1]]).toEqual([BOX.height - 90, 90]);
    expect([start, finish]).toEqual([{ x: a![0], y: a![1] }, { x: c![0], y: c![1] }]);
    const xs = places(lines[0]!).map(([x]) => x);
    expect((Math.min(...xs) + Math.max(...xs)) / 2).toBeCloseTo(BOX.width / 2, 0);
    expect(zoom).toBeLessThan(17);
  });

  it('draws points where the map library does', () => {
    // At this zoom the world is 512 * 2^zoom units wide. Along a parallel, that is linear.
    const { center, zoom, lines } = placeRoute([point(52, 4), point(52.01, 4.05)], density, BOX)!;
    const [x] = places(lines[0]!)[0]!;
    expect(x).toBeCloseTo(BOX.width / 2 + ((4 - center[0]) / 360) * 512 * 2 ** zoom * density, 0);
    expect(center[1]).toBeGreaterThan(52);
    expect(center[1]).toBeLessThan(52.01);
  });

  it('has a background that covers the map', () => {
    const { units, pixels } = backgroundSize(density, BOX);
    for (const side of ['width', 'height'] as const) {
      expect([Number.isInteger(units[side]), pixels[side] >= BOX[side], pixels[side] - BOX[side] < density]).toEqual([true, true, true]);
    }
  });
});

it('does not zoom in endlessly on a short route', () => {
  const { zoom, lines } = placeRoute([point(52, 4), point(52.00001, 4)], 3, BOX)!;
  expect(zoom).toBe(17);
  expect(places(lines[0]!).every(([x, y]) => Math.abs(x - BOX.width / 2) < 20 && Math.abs(y - BOX.height / 2) < 20)).toBe(true);
});

it('never draws a line across a pause', () =>
  expect(placeRoute([point(52, 4), point(52.01, 4), point(52.02, 4, 1), point(52.03, 4, 1)], 3, BOX)!.lines).toHaveLength(2));

it('has no map without a line', () => {
  expect(placeRoute([], 3, BOX)).toBeNull();
  expect(placeRoute([point(52, 4), point(52, 4)], 3, BOX)).toBeNull();
});

it('keeps the padding free that a style asks for', () => {
  const ys = (padding: number) => places(placeRoute([point(-45, 10), point(-44.9, 10)], 3, BOX, padding)!.lines[0]!).map(([, y]) => y);
  expect([ys(90), ys(60)]).toEqual([[610, 90], [640, 60]]);
});

it('has fewer points for the rings, but the same ends', () => {
  const line = Array.from({ length: 1001 }, (_, i) => `${i / 10},${i % 2}`).join(' ');
  const thin = thinLine(line).split(' ');
  expect([thin[0], thin.at(-1), thin.length > 10, thin.length < 20]).toEqual(['0,0', '100,0', true, true]);
  expect(thin.every((of) => line.split(' ').includes(of))).toBe(true);
  expect(thinLine('0,0 1,1')).toBe('0,0 1,1');
});

it('cuts off a name that does not fit, also between emoji', () => {
  expect(fitText('Sunset Run', 36, 500)).toBe('Sunset Run');
  for (const name of ['W'.repeat(60), 'A long name with many words in it '.repeat(2), '🏃'.repeat(60)]) {
    const short = fitText(name, 36, 500);
    expect(short).toMatch(/^.+…$/u);
    expect(short.isWellFormed()).toBe(true);
    expect(textWidth(short) * 36).toBeLessThanOrEqual(500);
  }
});

it('measures a name in capitals, because that is how it is drawn', () => {
  expect(displayWidth('sunrise')).toBe(displayWidth('SUNRISE'));
  const short = fitText('w'.repeat(60), 44, 800, displayWidth);
  expect([short.endsWith('…'), displayWidth(short) * 44 <= 800, short.length > 15]).toEqual([true, true, true]);
});

it('knows the widths of the letters, so that no line ends too early and none runs over the edge', () => {
  // Measured with the font file: 809 pixels.
  const line = 'Heerlijk rustig gelopen met Sam. De laatste twee';
  expect([readingWidth(line) * 38 >= 805, readingWidth(line) * 38 < 835]).toEqual([true, true]);
  // The bold letters are wider, an accent changes nothing, and wide letters count as wide.
  expect(textWidth(line)).toBeGreaterThan(readingWidth(line));
  expect(readingWidth('één café')).toBe(readingWidth('een cafe'));
  expect(displayWidth('Ŵ')).toBe(displayWidth('W'));
  // One character of Korean or Japanese is one, not its parts.
  expect([readingWidth('한') < 1.5, readingWidth('が') < 1.5, displayWidth('한') < 1.5]).toEqual([true, true, true]);
  for (const width of [readingWidth, textWidth]) expect([width('Œ') >= 1.23, width('…') >= 0.99, width('🏃') >= 1.3]).toEqual([true, true, true]);
});

describe('the lines of the description', () => {
  const [SPACE, SIZE, MAX_LINES] = [960, 38, 4];

  it('fill the space with the widths of the normal letters, also the last one', () => {
    const line = 'Heerlijk rustig gelopen met Sam. De laatste twee';
    expect(wrapText(`${line} kilometer`, SIZE, 830, MAX_LINES)).toEqual([line, 'kilometer']);
    expect(wrapText(line, SIZE, 830, 1)).toEqual([line]);
  });

  const wrap = (text: string) => wrapText(text, SIZE, SPACE, MAX_LINES);

  it('are only as many as needed, without its line breaks', () => {
    expect(wrap('')).toEqual([]);
    expect(wrap('Windy.\n\nWith  Kim.')).toEqual(['Windy. With Kim.']);
  });

  it('are at most four that fit, and end with dots when there is more', () => {
    const long = Array.from({ length: 100 }, (_, i) => `word${i}`).join(' ');
    const lines = wrap(long);
    expect(lines).toHaveLength(4);
    expect(lines.every((line) => readingWidth(line) * SIZE <= SPACE)).toBe(true);
    expect(lines.join(' ')).toMatch(/…$/);
    expect(long.startsWith(lines.join(' ').slice(0, -1).trim())).toBe(true);
  });

  it('break a word that is longer than a line, also between emoji', () => {
    for (const word of [`https://example.org/${'x'.repeat(100)}`, '🏃'.repeat(60)]) {
      const lines = wrap(word);
      expect(lines.length).toBeGreaterThan(1);
      expect(lines.join('')).toBe(word);
      expect(lines.every((line) => readingWidth(line) * SIZE <= SPACE && line.isWellFormed())).toBe(true);
    }
  });
});
