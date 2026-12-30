import { describe, expect, it } from 'vitest';
import {
  EDGES, FOOTER, GEAR_NAME_LEFT, GEAR_SIZE, LABEL_SIZE, layoutImage, LINE_HEIGHT, MAX_LINES, placeBig, placeTags, TAG_HEIGHT, TYPE_ICON,
  type Frame, type ImageLayout,
} from '../../src/core/imageLayout';
import { canHaveMap, IMAGE_STYLES, type ImageStyle } from '../../src/core/imageStyle';
import en from '../../src/locales/en.json';
import nl from '../../src/locales/nl.json';
import { displayWidth, IMAGE, textWidth } from '../../src/core/shareImage';
import { FIRST_CHOICES, SHARE_PARTS, type ShareChoices } from '../../src/core/sharing/choices';

/** Every combination that has a figure. */
const all = Array.from({ length: 2 ** SHARE_PARTS.length }, (_, n) =>
  Object.fromEntries(SHARE_PARTS.map((part, i) => [part, Boolean(n & (2 ** i))])) as ShareChoices)
  .filter(({ distance, moving, elevation, total }) => distance || moving || elevation || total);
const FIRST: ShareChoices = { ...FIRST_CHOICES, map: true };
const EVERYTHING = Object.fromEntries(SHARE_PARTS.map((part) => [part, true])) as ShareChoices;
const NOTHING_ELSE = Object.fromEntries(SHARE_PARTS.map((part) => [part, false])) as ShareChoices;

const layout = (style: ImageStyle, choices = FIRST, over: Partial<Parameters<typeof layoutImage>[0]> = {}): ImageLayout =>
  layoutImage({ style, choices, hasRoute: true, lineCount: 0, tagRows: 0, ...over });

/** The spaces from the top to the bottom. Those of figures next to each other are one. */
function spacesOf(of: ImageLayout, lineCount: number, tagRows: number): { name: string; from: number; to: number }[] {
  const tags = tagRows === 0 ? [] : [{ name: 'tags', from: of.tags.y, to: of.tags.y + tagRows * TAG_HEIGHT + (tagRows - 1) * 12 }];
  const lines = lineCount === 0 ? [] : [{ name: 'lines', from: of.description.y, to: of.description.y + lineCount * LINE_HEIGHT }];
  const figures = of.figures.map(({ y, size }) => ({ from: y - size - 32, to: y }));
  const rest = figures.length === 0 ? [] : [{ name: 'figures', from: Math.min(...figures.map(({ from }) => from)), to: Math.max(...figures.map(({ to }) => to)) }];
  const route = of.route ? [{ name: 'route', from: of.route.y, to: of.route.y + of.route.height }] : [];
  const big = of.big ? [{ name: 'big', from: of.big.space.y, to: of.big.space.y + of.big.space.height }] : [];
  const header = { name: 'header', from: of.header.icon.y, to: of.header.icon.y + TYPE_ICON };
  // The route is drawn over the large figure.
  return [header, ...tags, ...lines, ...(route.length > 0 ? route : big), ...rest];
}

describe.each(IMAGE_STYLES)('the layout of %s', (style) => {
  it('keeps everything apart and above the footer, whatever the runner chose', () => {
    expect(all).toHaveLength(1920);
    const bottom = IMAGE.height - FOOTER;
    for (const choices of all) {
      for (const [hasRoute, lineCount, tagRows] of [
        [true, 0, 0], [false, 0, 0], [true, 1, 0], [true, MAX_LINES, 0], [false, MAX_LINES, 0], [true, 0, 1], [true, MAX_LINES, 2], [false, MAX_LINES, 2],
      ] as const) {
        const of = layout(style, choices, { hasRoute, lineCount, tagRows });
        const message = JSON.stringify({ choices, hasRoute, lineCount, tagRows });
        const spaces = spacesOf(of, lineCount, tagRows);
        const isApart = spaces.every(({ from, to }, i) => from < to && (i === 0 || from >= spaces[i - 1]!.to));
        if (!isApart) expect(spaces, message).toBe('apart');
        if (spaces.at(-1)!.to > bottom) expect(spaces.at(-1), message).toBe('above the footer');
        if ((of.route !== null) !== hasRoute) expect(of.route, message).toBe(hasRoute);
        if (of.route && of.route.height < 380) expect(of.route, message).toBe('high enough');
      }
    }
  });

  it('has exactly the figures that are on, each of them once', () => {
    const of = { distance: ['distance'], elevation: ['gain'], moving: ['movingTime', 'movingPace'], total: ['totalTime', 'averagePace'] };
    for (const choices of all) {
      const expected = Object.entries(of).flatMap(([part, figures]) => (choices[part as keyof typeof of] ? figures : []));
      const { big, figures } = layout(style, choices);
      expect([...(big ? [big.figure] : []), ...figures.map(({ figure }) => figure)].sort()).toEqual(expected.sort());
    }
  });

  it('gives the space of what is off to the route', () => {
    const heightOf = (lineCount: number, tagRows: number) => layout(style, FIRST, { lineCount, tagRows }).route!.height;
    expect([heightOf(0, 0) > heightOf(0, 1), heightOf(0, 1) > heightOf(0, 2), heightOf(0, 0) > heightOf(1, 0), heightOf(1, 0) > heightOf(4, 0)])
      .toEqual([true, true, true, true]);
  });

  it('keeps the figures next to each other within the edges', () => {
    for (const hasRoute of [true, false]) {
      for (const choices of all) {
        for (const { x, width } of layout(style, choices, { hasRoute }).figures) {
          expect(x).toBeGreaterThanOrEqual(EDGES.left);
          expect(x + width).toBeLessThanOrEqual(EDGES.right + 0.001);
        }
      }
    }
  });

  it('has columns that are wide enough for the longest values', () => {
    for (const hasRoute of [true, false]) {
      for (const choices of all) {
        for (const { size, width } of layout(style, choices, { hasRoute }).figures) {
          for (const [value, unit] of [['11:23:20', ''], ['1.234', 'M'], ['312.35', 'KM'], ['28.4', 'KM/H'], ['10:22', '/100 M']] as const) {
            expect(displayWidth(value) * size + 10 + displayWidth(unit) * 28).toBeLessThan(width);
          }
        }
      }
    }
  });

  it('has the date and time below the name, and puts one of them alone beside the middle of the icon', () => {
    const { header } = layout(style);
    expect(header.when - header.name).toBeGreaterThan(32);
    const middle = header.icon.y + TYPE_ICON / 2;
    const name = layout(style, { ...FIRST, date: false }).header.name;
    const when = layout(style, { ...FIRST, name: false }).header.when;
    // Half of the height of the capitals above the middle, and half below it.
    expect([Math.abs(name - 19 - middle) < 3, Math.abs(when - 11 - middle) < 3]).toEqual([true, true]);
    // The time of day counts as well.
    expect(layout(style, { ...FIRST, date: false, time: true }).header).toEqual(header);
  });
});

it('has columns that are wide enough for the name of every figure', () => {
  const { width } = layout('map').figures[0]!;
  for (const { record, activity, image } of [en, nl]) {
    const names = [
      record.distance, image.gain, activity.movingTime, activity.movingPace, activity.movingSpeed, activity.totalTime, record.averagePace, record.averageSpeed,
    ];
    // With the space between the letters.
    for (const name of names) expect(textWidth(name.toUpperCase()) * 24 + name.length * 0.9, name).toBeLessThan(width - 12);
  }
});

describe('the large figure', () => {
  it('is the first one that is on, only in Poster', () => {
    for (const style of IMAGE_STYLES) {
      const bigOf = (choices: ShareChoices) => layout(style, choices).big?.figure ?? null;
      expect([
        bigOf(EVERYTHING), bigOf({ ...EVERYTHING, distance: false }), bigOf({ ...EVERYTHING, distance: false, moving: false }),
        bigOf({ ...NOTHING_ELSE, total: true }),
      ]).toEqual(style === 'poster' ? ['distance', 'movingTime', 'gain', 'totalTime'] : [null, null, null, null]);
    }
  });

  const VALUES: [string, string | undefined][] = [
    ['0.00', 'km'], ['8,42', 'km'], ['42.20', 'km'], ['1,234.56', 'km'], ['46:18', undefined], ['1:46:18', undefined], ['123:46:18', undefined], ['8', 'm'],
  ];

  it('fits in its space with its unit, also when it is long', () => {
    for (const choices of [FIRST, EVERYTHING, { ...NOTHING_ELSE, distance: true }]) {
      for (const [hasRoute, lineCount, tagRows] of [[true, 0, 0], [true, 4, 2], [false, 0, 0], [false, 4, 2]] as const) {
        const big = layout('poster', choices, { hasRoute, lineCount, tagRows }).big!;
        const { space } = big;
        for (const [value, unit] of VALUES) {
          const { x, y, size, unitX, unitSize } = placeBig(value, unit, big);
          const right = unit === undefined ? x + displayWidth(value) * size : unitX + displayWidth(unit) * unitSize;
          const message = JSON.stringify({ value, space });
          expect(size, message).toBeGreaterThan(100);
          expect(x, message).toBeGreaterThanOrEqual(space.x);
          expect(right, message).toBeLessThanOrEqual(space.x + space.width);
          expect(y - 0.87 * size, message).toBeGreaterThanOrEqual(space.y);
          // A comma goes below the line.
          expect(y + 0.12 * size, message).toBeLessThanOrEqual(space.y + space.height);
          if (unit !== undefined) expect(unitX, message).toBeGreaterThan(x + displayWidth(value) * size);
        }
      }
    }
  });

  it('is smaller when it is long', () => {
    const big = layout('poster').big!;
    expect(placeBig('1:46:18', undefined, big).size).toBeLessThan(placeBig('46:18', undefined, big).size);
  });
});

it('leaves no room for a map in the styles that have none', () => expect(IMAGE_STYLES.filter(canHaveMap)).toEqual(['map']));

describe('the gear and the labels', () => {
  const SPACE = 880;
  const place = (gear: string | null, labels: string[]) => {
    const tags = placeTags(gear, labels, SPACE);
    const both = [...(tags.gear ? [{ ...tags.gear, needs: textWidth(tags.gear.text) * GEAR_SIZE + GEAR_NAME_LEFT }] : []),
      ...tags.labels.map((label) => ({ ...label, needs: textWidth(label.text) * LABEL_SIZE }))];
    for (const { x, y, width, needs } of both) {
      expect([x >= 0, x + width <= SPACE, needs <= width, y <= TAG_HEIGHT + 12]).toEqual([true, true, true, true]);
    }
    // In the order of reading, and never over each other.
    both.slice(1).forEach(({ x, y }, i) => expect(y > both[i]!.y || (y === both[i]!.y && x > both[i]!.x + both[i]!.width)).toBe(true));
    return { rows: tags.rows, texts: both.map(({ text }) => text) };
  };

  it('are on one line, with the gear first', () => {
    expect(place(null, [])).toEqual({ rows: 0, texts: [] });
    expect(place('Flash', [])).toEqual({ rows: 1, texts: ['Flash'] });
    expect(place(null, ['Race'])).toEqual({ rows: 1, texts: ['Race'] });
    expect(place('Flash', ['Race', 'Long run'])).toEqual({ rows: 1, texts: ['Flash', 'Race', 'Long run'] });
    expect(placeTags(null, ['Race'], SPACE).labels[0]!.x).toBe(0);
  });

  it('go to a second row when they do not fit', () => {
    const labels = ['Long run on Saturday', 'Together with Sammie'];
    expect(place('Snelle blauwe', labels)).toEqual({ rows: 2, texts: ['Snelle blauwe', ...labels] });
  });

  it('are cut when two rows are not enough, also between emoji', () => {
    for (const char of ['W', 'M', '🏃', '漢']) {
      const { rows, texts } = place(char.repeat(30), [char.repeat(20), char.repeat(19), char.repeat(18)]);
      expect([rows, texts.length]).toEqual([2, 4]);
      for (const text of texts) expect([text.endsWith('…'), text.isWellFormed(), [...text].length > 5]).toEqual([true, true, true]);
    }
  });
});

it('has a frame of the route that is as wide as the image', () => {
  const frames = IMAGE_STYLES.map((style) => layout(style).route as Frame);
  expect(frames.map(({ x, width }) => [x, width])).toEqual([[0, 1080], [0, 1080], [0, 1080], [0, 1080]]);
});
