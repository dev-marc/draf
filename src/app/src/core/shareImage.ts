import { routeLines, type RoutePoint } from './analysis/route';
import type { ShareChoices } from './sharing/choices';
import { hasLine } from './sharing/trim';

/** In pixels. */
export const IMAGE = { width: 1080, height: 1350 } as const;

/** At the left and right of texts and figures. */
export const SIDE = 60;
export const IMAGE_SPACE = IMAGE.width - 2 * SIDE;

/** The strip with the icon, name and date, and the footer with the logo. */
const STRIP = 104;
export const FOOTER = 92;
/** The gear below the strip: its icon with the name beside it. */
export const GEAR_ICON = 48;
export const GEAR_SIZE = 30;
/** Leaves enough for the widest name in Latin letters. */
export const GEAR_NAME_LEFT = SIDE + GEAR_ICON + 12;
export const GEAR_NAME_SPACE = IMAGE.width - SIDE - GEAR_NAME_LEFT;
/** Between the gear and what follows. */
const BELOW_GEAR = 20;
/** The labels below the strip and the gear. */
export const LABEL_SIZE = 28;
export const LABEL_HEIGHT = 48;
export const LABEL_GAP = 12;
/** At the left and right of the text in a label. */
const LABEL_SIDE = 20;
/** Between the last row of labels and what follows. */
const BELOW_LABELS = 20;
/** The description below the strip, the gear and the labels, in at most this many lines. */
export const MAX_LINES = 4;
export const DESCRIPTION_SIZE = 32;
export const LINE_HEIGHT = 38;
/** Between the last line and the map. */
const BELOW_LINES = 20;
/** The lime line below the map. */
export const BORDER = 12;
/** Of the figures: above and below them, and between the rows. */
const SPACE = 40;
const GAP = 26;
/** From the top of a row to the top of its figures. */
const LABEL = 38;
export const FIGURE_SIZE = 64;
/** The most figures next to each other. */
export const IN_ROW = 3;

export type ImageFigure = 'distance' | 'gain' | 'movingTime' | 'movingPace' | 'totalTime' | 'averagePace';
export type ImageRow = { y: number; figures: ImageFigure[] };
export type ImageLayout = {
  /** Always there, because it has the icon of the type. */
  strip: { height: number };
  /** Null without gear. */
  gear: { y: number } | null;
  /** Where the first line of the description begins. */
  description: { y: number };
  /** The map or the shape, with its border. Null without a route. */
  map: { y: number; height: number } | null;
  rows: ImageRow[];
};

export type ImageLabel = { text: string; x: number; y: number; width: number };

/** Where the labels begin: below the strip, and below the gear if that is there. */
const labelsTop = (hasGear: boolean): number => STRIP + (hasGear ? GEAR_ICON + BELOW_GEAR : 0);

/** Side by side, on at most two rows. Labels that are too wide for that are cut. */
export function placeLabels(names: readonly string[], hasGear: boolean): { labels: ImageLabel[]; rows: number } {
  const place = (space: number) => {
    const labels: ImageLabel[] = [];
    let [x, row] = [0, 0];
    for (const name of names) {
      const text = fitText(name, LABEL_SIZE, space - 2 * LABEL_SIDE);
      const width = Math.ceil(textWidth(text) * LABEL_SIZE) + 2 * LABEL_SIDE;
      if (x > 0 && x + width > IMAGE_SPACE) [x, row] = [0, row + 1];
      labels.push({ text, x: SIDE + x, y: labelsTop(hasGear) + row * (LABEL_HEIGHT + LABEL_GAP), width });
      x += width + LABEL_GAP;
    }
    return { labels, rows: names.length === 0 ? 0 : row + 1 };
  };
  const placed = place(IMAGE_SPACE);
  return placed.rows <= 2 ? placed : place((IMAGE_SPACE - LABEL_GAP) / 2);
}

/** What is off leaves no gap: the map takes the space that is left, or the figures go to the middle. */
export function layoutImage(choices: ShareChoices, hasRoute: boolean, lineCount: number, labelRows: number): ImageLayout {
  const all: ImageFigure[] = [];
  if (choices.distance) all.push('distance');
  if (choices.moving) all.push('movingTime', 'movingPace');
  if (choices.elevation) all.push('gain');
  if (choices.total) all.push('totalTime', 'averagePace');
  const figures: ImageFigure[][] = [];
  for (let i = 0; i < all.length; i += IN_ROW) figures.push(all.slice(i, i + IN_ROW));

  const rowHeight = LABEL + FIGURE_SIZE;
  const height = figures.length * rowHeight + GAP * (figures.length - 1);
  const labelsHeight = labelRows > 0 ? labelRows * (LABEL_HEIGHT + LABEL_GAP) - LABEL_GAP + BELOW_LABELS : 0;
  const textTop = labelsTop(choices.gear) + labelsHeight;
  const top = textTop + (lineCount > 0 ? lineCount * LINE_HEIGHT + BELOW_LINES : 0);
  const bottom = IMAGE.height - FOOTER;
  const start = hasRoute ? bottom - SPACE - height : top + (bottom - top - height) / 2;
  return {
    strip: { height: STRIP },
    gear: choices.gear ? { y: STRIP } : null,
    description: { y: textTop },
    map: hasRoute ? { y: top, height: start - SPACE - top } : null,
    rows: figures.map((row, i) => ({ y: start + i * (rowHeight + GAP), figures: row })),
  };
}

/** About the width of a figure in Anton, as a part of the font size. SVG cannot measure it. */
export const displayWidth = (value: string): number =>
  [...value].reduce((width, character) => width + (/[:.,]/.test(character) ? 0.24 : character === '1' ? 0.33 : 0.49), 0);

/** About the width of a text in Archivo, as a part of the font size. SVG cannot measure it, so this is on the safe side. */
export function textWidth(text: string): number {
  let width = 0;
  for (const char of text) {
    if (/[ .,:;'!|ijlI]/.test(char)) width += 0.34;
    else if (/[a-z0-9]/.test(char)) width += /[mw]/.test(char) ? 0.95 : 0.62;
    else if (/[A-Z]/.test(char)) width += /[MW]/.test(char) ? 1 : 0.76;
    else if (/[@%Æ]/.test(char)) width += 1.1;
    // Accents, other alphabets and emoji.
    else width += char.codePointAt(0)! < 0x250 ? 0.76 : 1.3;
  }
  return width;
}

/** Cuts a text that is too long, with dots at the end. */
export function fitText(text: string, size: number, space: number): string {
  if (textWidth(text) * size <= space) return text;
  const chars = [...text];
  while (chars.length > 0 && textWidth(`${chars.join('')}…`) * size > space) chars.pop();
  return `${chars.join('').trimEnd()}…`;
}

/** Divides a text over lines, without its line breaks. The last line ends with dots when there is more. */
export function wrapText(text: string, size: number, space: number, maxLines: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const fits = (line: string): boolean => textWidth(line) * size <= space;
  const lines: string[] = [];
  while (words.length > 0) {
    if (lines.length === maxLines - 1) return [...lines, fitText(words.join(' '), size, space)];
    let line = words.shift()!;
    while (words.length > 0 && fits(`${line} ${words[0]}`)) line += ` ${words.shift()}`;
    if (!fits(line)) {
      // One word that is longer than a line, such as a link.
      const chars = [...line];
      let count = chars.length;
      while (count > 1 && !fits(chars.slice(0, count).join(''))) count--;
      line = chars.slice(0, count).join('');
      words.unshift(chars.slice(count).join(''));
    }
    lines.push(line);
  }
  return lines;
}

/** Between the route and the edges of the map. */
const PADDING = 90;
/** Of the map at zoom 0, in units of the map library. */
const WORLD = 512;
/** A very short route still gets some surroundings. */
const MAX_ZOOM = 17;

export type Place = { x: number; y: number };
export type MapView = { center: [lon: number, lat: number]; zoom: number };
export type ImageRoute = MapView & {
  /** One SVG `points` attribute for each segment, in pixels of the map. */
  lines: string[];
  start: Place;
  finish: Place;
};

/** Web Mercator, as in the map: the world is 1 wide and 1 high. */
const mercatorX = (lon: number): number => (lon + 180) / 360;
const mercatorY = (lat: number): number => {
  const sin = Math.sin((lat * Math.PI) / 180);
  return 0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI);
};
const latitudeOf = (y: number): number => (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI;

export type Box = { width: number; height: number };

/**
 * Where the map and the route on it go, in a box of pixels. `visible` is only the part that is shared, so that the place of the map says
 * nothing about the hidden parts. `density` is the number of pixels in a unit of the map library. Null without a line.
 */
export function placeRoute(visible: RoutePoint[], density: number, { width, height }: Box): ImageRoute | null {
  if (!hasLine(visible)) return null;
  const lines = routeLines(visible).map((line) => line.map(([lon, lat]): Place => ({ x: mercatorX(lon), y: mercatorY(lat) })));
  let [left, right, top, bottom] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const { x, y } of lines.flat()) {
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  }
  const middle = { x: (left + right) / 2, y: (top + bottom) / 2 };
  // One of both can be zero, for a route straight along a street.
  const fits = Math.min((width - 2 * PADDING) / (right - left), (height - 2 * PADDING) / (bottom - top));
  const zoom = Math.min(Math.log2(fits / (WORLD * density)), MAX_ZOOM);
  const scale = WORLD * density * 2 ** zoom;
  const project = ({ x, y }: Place): Place => ({
    x: Math.round(((x - middle.x) * scale + width / 2) * 10) / 10,
    y: Math.round(((y - middle.y) * scale + height / 2) * 10) / 10,
  });
  return {
    center: [middle.x * 360 - 180, latitudeOf(middle.y)],
    zoom,
    lines: lines.map((line) => line.map(project).map(({ x, y }) => `${x},${y}`).join(' ')),
    start: project(lines[0]![0]!),
    finish: project(lines.at(-1)!.at(-1)!),
  };
}

/** The map library takes whole units. The background is therefore a little larger than the map, with the same middle. */
export function backgroundSize(density: number, { width, height }: Box): { units: Box; pixels: Box } {
  const units = { width: Math.ceil(width / density), height: Math.ceil(height / density) };
  return { units, pixels: { width: units.width * density, height: units.height * density } };
}
