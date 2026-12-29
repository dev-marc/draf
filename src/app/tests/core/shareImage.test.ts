import { describe, expect, it } from 'vitest';
import type { RoutePoint } from '../../src/core/analysis/route';
import { backgroundSize, BORDER, FIGURE_SIZE, fitText, FOOTER, GEAR_NAME_SPACE, GEAR_SIZE, IMAGE, IMAGE_SPACE, layoutImage, LINE_HEIGHT, MAX_LINES, placeRoute, textWidth, wrapText } from '../../src/core/shareImage';
import { FIRST_CHOICES, SHARE_PARTS, type ShareChoices } from '../../src/core/sharing/choices';

const BOX = { width: 1080, height: 700 };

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

it('has room for a name of gear of 30 characters, also the widest', () => {
  for (const name of ['W'.repeat(30), 'Snelle blauwe hardloopschoenen']) expect(fitText(name, GEAR_SIZE, GEAR_NAME_SPACE)).toBe(name);
});

describe('the layout', () => {
  /** Every combination that has a figure. */
  const all = Array.from({ length: 2 ** SHARE_PARTS.length }, (_, n) =>
    Object.fromEntries(SHARE_PARTS.map((part, i) => [part, Boolean(n & (2 ** i))])) as ShareChoices)
    .filter(({ distance, moving, elevation, total }) => distance || moving || elevation || total);

  it('keeps everything apart and above the footer, whatever the runner chose', () => {
    expect(all).toHaveLength(960);
    for (const choices of all) {
      for (const [hasRoute, lines] of [[true, 0], [false, 0], [true, 1], [true, MAX_LINES], [false, MAX_LINES]] as const) {
        const { strip, gear, description, map, rows } = layoutImage(choices, hasRoute, lines);
        const message = JSON.stringify({ choices, hasRoute, lines });
        // The icon is always there.
        expect(strip.height, message).toBeGreaterThan(100);
        expect(map !== null, message).toBe(hasRoute);
        expect(gear, message).toEqual(choices.gear ? { y: strip.height } : null);
        // The icon of 48, and the space below it.
        const top = strip.height + (choices.gear ? 68 : 0);
        expect(description.y, message).toBe(top);
        let y = top + (lines > 0 ? lines * LINE_HEIGHT + 20 : 0);
        if (map) {
          expect(map.y, message).toBe(y);
          expect(map.height - BORDER, message).toBeGreaterThan(400);
          y += map.height;
        }
        for (const row of rows) {
          expect(row.y, message).toBeGreaterThan(y);
          // The bottom of the figures: see ShareImage.
          y = row.y + 32 + FIGURE_SIZE;
        }
        expect(y, message).toBeLessThan(IMAGE.height - FOOTER);
      }
    }
  });

  it('has at most three figures next to each other, and never starts a row too early', () => {
    for (const choices of all) {
      const counts = layoutImage(choices, true, 0).rows.map(({ figures }) => figures.length);
      expect(counts.slice(0, -1).every((count) => count === 3) && counts.at(-1)! >= 1 && counts.at(-1)! <= 3, JSON.stringify(choices)).toBe(true);
    }
    const everything = { ...FIRST_CHOICES, elevation: true, total: true, map: true };
    expect(layoutImage(everything, true, MAX_LINES).rows.map(({ figures }) => figures))
      .toEqual([['distance', 'movingTime', 'movingPace'], ['gain', 'totalTime', 'averagePace']]);
  });

  it('has exactly the figures that are on', () => {
    const of = { distance: ['distance'], elevation: ['gain'], moving: ['movingTime', 'movingPace'], total: ['totalTime', 'averagePace'] };
    for (const choices of all) {
      const expected = Object.entries(of).flatMap(([part, figures]) => (choices[part as keyof typeof of] ? figures : []));
      expect(layoutImage(choices, true, 0).rows.flatMap(({ figures }) => figures).sort()).toEqual(expected.sort());
    }
    expect(layoutImage({ ...FIRST_CHOICES, map: true }, true, 0).rows.map(({ figures }) => figures)).toEqual([['distance', 'movingTime', 'movingPace']]);
  });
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

describe('the lines of the description', () => {
  const wrap = (text: string) => wrapText(text, 32, IMAGE_SPACE, MAX_LINES);

  it('are only as many as needed, without its line breaks', () => {
    expect(wrap('')).toEqual([]);
    expect(wrap('Windy.\n\nWith  Kim.')).toEqual(['Windy. With Kim.']);
  });

  it('are at most four that fit, and end with dots when there is more', () => {
    const long = Array.from({ length: 100 }, (_, i) => `word${i}`).join(' ');
    const lines = wrap(long);
    expect(lines).toHaveLength(4);
    expect(lines.every((line) => textWidth(line) * 32 <= IMAGE_SPACE)).toBe(true);
    expect(lines.join(' ')).toMatch(/…$/);
    expect(long.startsWith(lines.join(' ').slice(0, -1).trim())).toBe(true);
  });

  it('break a word that is longer than a line, also between emoji', () => {
    for (const word of [`https://example.org/${'x'.repeat(100)}`, '🏃'.repeat(60)]) {
      const lines = wrap(word);
      expect(lines.length).toBeGreaterThan(1);
      expect(lines.join('')).toBe(word);
      expect(lines.every((line) => textWidth(line) * 32 <= IMAGE_SPACE && line.isWellFormed())).toBe(true);
    }
  });
});
