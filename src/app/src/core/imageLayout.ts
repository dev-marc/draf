import { isFramed, type ImageStyle } from './imageStyle';
import { displayWidth, fitText, IMAGE, SIDE, textWidth, type Box, type Place } from './shareImage';
import type { ShareChoices } from './sharing/choices';

/** Where everything of a shared image goes, in pixels. The colours are in `ShareImage`. */

export type Frame = Place & Box;

/** The icon of the type, with the name and the date beside it. */
export const TYPE_ICON = 80;
export const NAME_SIZE = 44;
export const WHEN_SIZE = 32;
/** From the icon to the texts beside it. */
const BESIDE_ICON = 18;

/** The line with the gear and the labels, on at most two rows. */
export const TAG_HEIGHT = 48;
const TAG_GAP = 12;
export const GEAR_ICON = 36;
export const GEAR_SIZE = 30;
/** From the icon of the gear to its name. */
export const GEAR_NAME_LEFT = 48;
export const LABEL_SIZE = 28;
/** At the left and right of the text in a label. */
const LABEL_SIDE = 20;

export const DESCRIPTION_SIZE = 38;
export const LINE_HEIGHT = 46;
/** The description has at most this many lines. */
export const MAX_LINES = 4;
/** From the top of the description to the line that the first letters stand on. */
export const FIRST_LINE = 34;

/** Below the header, the tags and the description. */
const SPACE_BELOW = 20;
export const FOOTER = 92;
/** The lime line below the map or the image. */
export const BORDER = 12;
/** Above and below the figures, and between their rows. */
const SPACE = 40;
const GAP = 26;
/** From the top of a figure to the top of its value, for its label. */
const LABEL = 32;
export const FIGURE_SIZE = 64;
/** The most figures next to each other. */
const IN_ROW = 3;

/** Of the letters of Anton, as a part of the font size: how high a figure is, and how far a comma goes below it. */
const HIGH = 0.87;
const LOW = 0.12;
/** How far a slanted figure leans to the right. */
const LEAN = 0.13;
const UNIT_GAP = 14;

export type ImageFigure = 'distance' | 'gain' | 'movingTime' | 'movingPace' | 'totalTime' | 'averagePace';
/** `y` is the line that the value stands on. */
export type PlacedFigure = Place & { figure: ImageFigure; size: number; width: number };

export type ImageLayout = {
  /** `name` and `when` are the lines that the texts stand on. */
  header: { icon: Place; textLeft: number; name: number; when: number };
  /** Of the line with gear and labels. */
  tags: Place;
  /** Where the description begins. */
  description: Place;
  /** The map, the shape of the route, or the image of the runner. Null without any of them. */
  route: Frame | null;
  /** The large figure, and the space for it. Null in a style without one. */
  big: { figure: ImageFigure; space: Frame; isLow: boolean } | null;
  figures: PlacedFigure[];
};

/** What the text can use, from the left to the right. */
export const EDGES = { left: SIDE, right: IMAGE.width - SIDE };

export type ImageTag = Place & { text: string; width: number };
export type ImageTags = { gear: ImageTag | null; labels: ImageTag[]; rows: number };

/** The gear and then the labels, from the place where their line begins. What does not fit goes to a second row. Names are cut when that is not enough. */
export function placeTags(gear: string | null, labels: readonly string[], space: number): ImageTags {
  const place = (most: number): ImageTags => {
    let [x, row] = [0, 0];
    const next = (text: string, size: number, more: number): ImageTag => {
      const short = fitText(text, size, most - more);
      const width = Math.ceil(textWidth(short) * size) + more;
      if (x > 0 && x + width > space) [x, row] = [0, row + 1];
      const tag = { text: short, x, y: row * (TAG_HEIGHT + TAG_GAP), width };
      x += width + TAG_GAP;
      return tag;
    };
    const placed = {
      gear: gear === null ? null : next(gear, GEAR_SIZE, GEAR_NAME_LEFT),
      labels: labels.map((label) => next(label, LABEL_SIZE, 2 * LABEL_SIDE)),
    };
    return { ...placed, rows: x === 0 ? 0 : row + 1 };
  };
  const placed = place(space);
  // Two always fit next to each other then, and there are at most four.
  return placed.rows <= 2 ? placed : place((space - TAG_GAP) / 2);
}

/** Every figure that is on. Without GPS points there is no pace. */
function figuresOf(choices: ShareChoices, hasPoints: boolean): ImageFigure[] {
  const all: ImageFigure[] = [];
  if (choices.distance) all.push('distance');
  if (choices.moving) all.push('movingTime', 'movingPace');
  if (choices.elevation) all.push('gain');
  if (choices.total) all.push('totalTime');
  if (choices.total && hasPoints) all.push('averagePace');
  return all;
}

/** From the top of a row of figures to the top of the next one. */
const ROW_HEIGHT = LABEL + FIGURE_SIZE + GAP;

/** In columns, from the top of the first row. */
function placeFigures(figures: ImageFigure[], top: number): PlacedFigure[] {
  const width = (EDGES.right - EDGES.left) / IN_ROW;
  return figures.map((figure, i) => ({
    figure, size: FIGURE_SIZE, width, x: EDGES.left + (i % IN_ROW) * width, y: top + LABEL + FIGURE_SIZE + Math.floor(i / IN_ROW) * ROW_HEIGHT,
  }));
}

type Parts = {
  style: ImageStyle;
  choices: ShareChoices;
  /** Also true for an image of the runner, which is in the place of the route. */
  hasRoute: boolean;
  hasPoints?: boolean;
  lineCount: number;
  tagRows: number;
};

const tagsHeight = (rows: number): number => (rows === 0 ? 0 : rows * (TAG_HEIGHT + TAG_GAP) - TAG_GAP);
const linesHeight = (lines: number): number => (lines === 0 ? 0 : lines * LINE_HEIGHT);

/** The texts are beside the middle of the icon when only one of them is there. */
function headerAt(icon: Place, { name, date, time }: ShareChoices): ImageLayout['header'] {
  const isAlone = !name || !(date || time);
  return { icon, textLeft: icon.x + TYPE_ICON + BESIDE_ICON, name: icon.y + (isAlone ? 57 : 36), when: icon.y + (isAlone ? 52 : 78) };
}

/** What is off leaves no gap: the route, the map and the large figure take the space that is left. */
export function layoutImage({ style, choices, hasRoute, hasPoints = true, lineCount, tagRows }: Parts): ImageLayout {
  const tags = { x: EDGES.left, y: 136 };
  const description = { x: EDGES.left, y: tags.y + (tagRows > 0 ? tagsHeight(tagRows) + SPACE_BELOW : 0) };
  const top = description.y + (lineCount > 0 ? linesHeight(lineCount) + SPACE_BELOW : 0);
  const bottom = IMAGE.height - FOOTER;

  const all = figuresOf(choices, hasPoints);
  const hasBig = style === 'poster';
  const small = hasBig ? all.slice(1) : all;
  const rows = Math.ceil(small.length / IN_ROW);
  const height = rows === 0 ? 0 : rows * ROW_HEIGHT - GAP;
  // Without a route and a large figure, the figures go to the middle.
  const start = hasRoute || hasBig ? bottom - SPACE - height : top + (bottom - top - height) / 2;
  const end = rows === 0 ? bottom - SPACE_BELOW : start - SPACE;
  const space = { x: 0, y: top, width: IMAGE.width, height: end - top };
  return {
    header: headerAt({ x: EDGES.left, y: 34 }, choices),
    tags, description,
    route: hasRoute ? { ...space, height: space.height - (isFramed(style) ? BORDER : 0) } : null,
    big: hasBig ? { figure: all[0]!, space: { ...space, x: EDGES.left, width: EDGES.right - EDGES.left }, isLow: hasRoute } : null,
    figures: placeFigures(small, start),
  };
}

export type BigFigure = Place & { size: number; unitX: number; unitSize: number };

/** As large as fits, with its unit. At the bottom of the space when the route is drawn over it, and otherwise in the middle. */
export function placeBig(value: string, unit: string | undefined, { space, isLow }: NonNullable<ImageLayout['big']>): BigFigure {
  const unitSize = 72;
  const unitWidth = unit === undefined ? 0 : UNIT_GAP + displayWidth(unit) * unitSize;
  const margin = 24;
  const size = Math.floor(Math.min((space.height - 2 * margin) / (HIGH + LOW), (space.width - unitWidth) / (displayWidth(value) + LEAN)));
  const width = displayWidth(value) * size;
  const x = space.x + (space.width - width - unitWidth - LEAN * size) / 2;
  const lowest = space.y + space.height - margin - LOW * size;
  const base = isLow ? lowest : Math.min(lowest, space.y + (space.height + HIGH * size) / 2);
  return { x, y: base, size, unitX: x + width + UNIT_GAP, unitSize };
}
