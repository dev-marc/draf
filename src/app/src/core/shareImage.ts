import { routeLines, type RoutePoint } from './analysis/route';
import type { ShareChoices } from './sharing/choices';
import { hasLine } from './sharing/trim';

/** In pixels. */
export const IMAGE = { width: 1080, height: 1350 } as const;

/** The strip with the name and date, and the footer with the logo. */
const STRIP = 104;
export const FOOTER = 92;
/** The lime line below the map. */
export const BORDER = 12;
/** Of the figures: above and below them, between the rows, and in a row besides its figures. */
const SPACE = 40;
const GAP = 26;
const LABEL = 44;
export const FIGURE_SIZE = 84;

export type ImageFigure = 'distance' | 'gain' | 'movingTime' | 'movingPace' | 'totalTime' | 'averagePace';
export type ImageRow = { y: number; size: number; figures: ImageFigure[] };
export type ImageLayout = {
  /** Null when the name, date and time are all off. */
  strip: { height: number } | null;
  /** The map or the shape, with its border. Null without a route. */
  map: { y: number; height: number } | null;
  /** `size` is that of the first figure of the row. */
  rows: ImageRow[];
};

/** What is off leaves no gap: the map takes the space that is left, or the figures go to the middle. */
export function layoutImage(choices: ShareChoices, hasRoute: boolean): ImageLayout {
  const figures: ImageFigure[][] = [];
  if (choices.distance) figures.push(choices.elevation ? ['distance', 'gain'] : ['distance']);
  if (choices.moving) figures.push(['movingTime', 'movingPace']);
  if (choices.total) figures.push(['totalTime', 'averagePace']);
  if (choices.elevation && !choices.distance) figures.push(['gain']);

  // The first figure is large, but leaves room for one next to it.
  const first = figures[0]?.length === 2 ? 112 : figures.length > 1 ? 150 : 190;
  const strip = choices.name || choices.date || choices.time ? { height: STRIP } : null;
  const top = strip?.height ?? 0;
  const heights = figures.map((_, i) => LABEL + (i === 0 ? first : FIGURE_SIZE));
  const height = heights.reduce((sum, row) => sum + row, 0) + GAP * Math.max(0, figures.length - 1);
  const bottom = IMAGE.height - FOOTER;
  const start = hasRoute ? bottom - SPACE - height : top + (bottom - top - height) / 2;
  return {
    strip,
    map: hasRoute ? { y: top, height: start - SPACE - top } : null,
    rows: figures.map((row, i) => ({
      y: start + heights.slice(0, i).reduce((sum, h) => sum + h + GAP, 0),
      size: i === 0 ? first : FIGURE_SIZE,
      figures: row,
    })),
  };
}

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
