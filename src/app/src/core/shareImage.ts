import { routeLines, type RoutePoint } from './analysis/route';
import { hasLine } from './sharing/trim';

/** In pixels. */
export const IMAGE = { width: 1080, height: 1350 } as const;

/** At the left and right of texts and figures. */
export const SIDE = 60;

/** About the width of a text in Archivo, as a part of the font size. SVG cannot measure it, so this is on the safe side. */
export function textWidth(text: string): number {
  let width = 0;
  for (const char of text) {
    if (char === ' ') width += 0.22;
    else if (/[.,:;'!|ijlI]/.test(char)) width += 0.34;
    else if (/[frt]/.test(char)) width += 0.42;
    else if (/[a-z0-9]/.test(char)) width += /[mw]/.test(char) ? 0.95 : 0.64;
    else if (/[A-Z]/.test(char)) width += /[MW]/.test(char) ? 1 : /[GOQ]/.test(char) ? 0.82 : 0.79;
    else if (/[@%Æ]/.test(char)) width += 1.1;
    // Accents, other alphabets and emoji.
    else width += char.codePointAt(0)! < 0x250 ? 0.76 : 1.3;
  }
  return width;
}

/** About the width of a text in Anton, in capitals, in the same way. */
export function displayWidth(text: string): number {
  let width = 0;
  for (const char of text.toUpperCase()) {
    if (/[ .,:;'!|IÌÍÎÏ]/.test(char)) width += 0.24;
    else if (char === '1') width += 0.33;
    else if (/[0-9]/.test(char)) width += 0.49;
    else if (/[MWÆŒĲ…]/.test(char)) width += 0.76;
    else if (/[@%]/.test(char)) width += 1.1;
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
