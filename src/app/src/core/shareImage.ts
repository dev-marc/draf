import { routeLines, type RoutePoint } from './analysis/route';
import { hasLine } from './sharing/trim';

/** In pixels. */
export const IMAGE = { width: 1080, height: 1350 } as const;

/** At the left and right of texts and figures. */
export const SIDE = 60;

/** The widths of the characters from the space to `~` in Archivo, from the font files, in hundredths of the font size and rounded up. */
const REGULAR = [
  21, 28, 38, 59, 51, 95, 70, 21, 36, 36, 41, 63, 28, 34, 28, 30, 58, 53, 57, 58, 56, 58, 58, 56, 58, 58, 30, 30, 63, 63, 63, 58,
  101, 69, 70, 73, 74, 68, 62, 80, 74, 27, 56, 67, 54, 85, 74, 79, 67, 79, 73, 68, 61, 74, 65, 93, 68, 66, 64, 30, 30, 30, 63, 49,
  19, 55, 57, 52, 57, 55, 29, 56, 57, 23, 23, 52, 23, 86, 57, 57, 57, 57, 34, 51, 30, 57, 51, 73, 52, 51, 50, 36, 25, 36, 63,
];
const EXTRA_BOLD = [
  19, 32, 48, 63, 58, 99, 82, 27, 38, 38, 41, 65, 32, 34, 32, 31, 63, 63, 63, 63, 63, 63, 63, 63, 63, 63, 34, 34, 65, 65, 65, 62,
  101, 75, 75, 76, 76, 70, 65, 82, 79, 33, 63, 77, 63, 92, 79, 81, 70, 81, 75, 70, 68, 79, 73, 98, 74, 74, 69, 37, 31, 37, 65, 54,
  26, 62, 64, 62, 64, 62, 36, 64, 63, 29, 29, 61, 29, 94, 63, 64, 64, 64, 41, 58, 39, 63, 58, 86, 62, 58, 54, 40, 27, 40, 65,
];

/** An accent has no width of its own. Then puts together again what is one character, such as in Korean and Japanese. */
const withoutAccents = (text: string): string => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC');

function archivoWidth(text: string, widths: readonly number[]): number {
  let width = 0;
  for (const char of withoutAccents(text)) {
    const code = char.codePointAt(0)!;
    if (code >= 32 && code < 127) width += widths[code - 32]!;
    else if (/[‘’“”–]/.test(char)) width += 66;
    // Other letters, other alphabets and emoji, on the safe side.
    else width += code < 0x250 && !/[ŒǄǅǇǊ]/.test(char) ? 101 : char === '…' || char === '—' ? 101 : 145;
  }
  return width / 100;
}

/** The width of a text in the bold Archivo, as a part of the font size. SVG cannot measure it. */
export const textWidth = (text: string): number => archivoWidth(text, EXTRA_BOLD);

/** The width of a text in the normal Archivo, that of the description. */
export const readingWidth = (text: string): number => archivoWidth(text, REGULAR);

/** About the width of a text in Anton, in capitals, on the safe side. */
export function displayWidth(text: string): number {
  let width = 0;
  for (const char of withoutAccents(text.toUpperCase())) {
    if (/[ .,:;'!|I]/.test(char)) width += 0.24;
    else if (char === '1') width += 0.33;
    else if (/[0-9]/.test(char)) width += 0.49;
    else if (/[MWÆŒĲ…]/.test(char)) width += 0.76;
    else if (/[@%©®«»¼½¾]/.test(char)) width += 1.1;
    else width += char.codePointAt(0)! < 0x250 || /[–’]/.test(char) ? 0.52 : 1.3;
  }
  return width;
}

/** Cuts a text that is too long, with dots at the end. `widthOf` is for the letters that it gets. */
export function fitText(text: string, size: number, space: number, widthOf = textWidth): string {
  if (widthOf(text) * size <= space) return text;
  const chars = [...text];
  while (chars.length > 0 && widthOf(`${chars.join('')}…`) * size > space) chars.pop();
  return `${chars.join('').trimEnd()}…`;
}

/** Divides a text over lines, without its line breaks. The last line ends with dots when there is more. */
export function wrapText(text: string, size: number, space: number, maxLines: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const fits = (line: string): boolean => readingWidth(line) * size <= space;
  const lines: string[] = [];
  while (words.length > 0) {
    if (lines.length === maxLines - 1) return [...lines, fitText(words.join(' '), size, space, readingWidth)];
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
 * nothing about the hidden parts. `density` is the number of pixels in a unit of the map library, and `padding` what stays free at the
 * edges. Null without a line.
 */
export function placeRoute(visible: RoutePoint[], density: number, { width, height }: Box, padding: number): ImageRoute | null {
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
  const fits = Math.min((width - 2 * padding) / (right - left), (height - 2 * padding) / (bottom - top));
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

/** Between the points of a line for the rings, in pixels. */
const RING_STEP = 8;

/** With fewer points, because the rings draw every line many times. The first and last point stay. */
export function thinLine(line: string): string {
  const points = line.split(' ');
  let [lastX, lastY] = [Infinity, Infinity];
  return points.filter((point, i) => {
    const [x, y] = point.split(',').map(Number) as [number, number];
    if (i > 0 && i < points.length - 1 && Math.hypot(x - lastX, y - lastY) < RING_STEP) return false;
    [lastX, lastY] = [x, y];
    return true;
  }).join(' ');
}

/** The map library takes whole units. The background is therefore a little larger than the map, with the same middle. */
export function backgroundSize(density: number, { width, height }: Box): { units: Box; pixels: Box } {
  const units = { width: Math.ceil(width / density), height: Math.ceil(height / density) };
  return { units, pixels: { width: units.width * density, height: units.height * density } };
}
