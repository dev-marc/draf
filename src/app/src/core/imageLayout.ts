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
/** The lime line below the map, and the one below the number. */
export const BORDER = 12;
/** Above and below the figures, and between their rows. */
const SPACE = 40;
const GAP = 26;
/** From the top of a figure to the top of its value, for its label. */
const LABEL = 32;
export const FIGURE_SIZE = 64;
/** The most figures next to each other. */
const IN_ROW = 3;

/** The paper of the race number, its edges for texts, and the lowest that something on it can be. */
export const PAPER: Frame = { x: 40, y: 40, width: 1000, height: 1200 };
const PAPER_LEFT = 100;
const PAPER_RIGHT = 980;
const PAPER_BOTTOM = 1146;
/** Of the part with the number, when the route needs the rest. */
const MOST_NUMBER = 380;
/** Of the part with the route and the figures. */
const LEAST_BOTTOM = 330;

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
  /** Of the race number: where its black top ends, and its lime line begins. */
  paper: { top: number; line: number } | null;
};

/** What the text can use, from the left to the right. */
const EDGES = { left: SIDE, right: IMAGE.width - SIDE };
export const edgesOf = (style: ImageStyle): { left: number; right: number } =>
  (style === 'raceNumber' ? { left: PAPER_LEFT, right: PAPER_RIGHT } : EDGES);

/** Of the name. On the race number, it stays away from the hole at the right. */
export const nameSpace = (style: ImageStyle, textLeft: number): number => (style === 'raceNumber' ? 950 : EDGES.right) - textLeft;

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

const rowsOf = (figures: ImageFigure[], inRow: number): number => Math.ceil(figures.length / inRow);

/** In columns. `rowHeight` is from the top of a row to the top of the next one. */
function placeFigures(figures: ImageFigure[], { x, y, size, inRow, column, rowHeight }: Place & { size: number; inRow: number; column: number; rowHeight: number }): PlacedFigure[] {
  return figures.map((figure, i) => ({
    figure, size, width: column, x: x + (i % inRow) * column, y: y + LABEL + size + Math.floor(i / inRow) * rowHeight,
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

/** On black: everything except the race number. */
function layoutDark({ style, choices, hasRoute, hasPoints = true, lineCount, tagRows }: Parts): ImageLayout {
  const tags = { x: EDGES.left, y: 136 };
  const description = { x: EDGES.left, y: tags.y + (tagRows > 0 ? tagsHeight(tagRows) + SPACE_BELOW : 0) };
  const top = description.y + (lineCount > 0 ? linesHeight(lineCount) + SPACE_BELOW : 0);
  const bottom = IMAGE.height - FOOTER;

  const all = figuresOf(choices, hasPoints);
  const hasBig = style === 'poster';
  const small = hasBig ? all.slice(1) : all;
  const rowHeight = LABEL + FIGURE_SIZE + GAP;
  const rows = rowsOf(small, IN_ROW);
  const height = rows === 0 ? 0 : rows * rowHeight - GAP;
  // Without a route and a large figure, the figures go to the middle.
  const start = hasRoute || hasBig ? bottom - SPACE - height : top + (bottom - top - height) / 2;
  const end = rows === 0 ? bottom - SPACE_BELOW : start - SPACE;
  const space = { x: 0, y: top, width: IMAGE.width, height: end - top };
  return {
    header: headerAt({ x: EDGES.left, y: 34 }, choices),
    tags, description,
    route: hasRoute ? { ...space, height: space.height - (isFramed(style) ? BORDER : 0) } : null,
    big: hasBig ? { figure: all[0]!, space: { ...space, x: EDGES.left, width: EDGES.right - EDGES.left }, isLow: hasRoute } : null,
    figures: placeFigures(small, { x: EDGES.left, y: start, size: FIGURE_SIZE, inRow: IN_ROW, column: (EDGES.right - EDGES.left) / IN_ROW, rowHeight }),
    paper: null,
  };
}

/** The number takes the space that the rest leaves. The route is at the right of the figures. */
function layoutPaper({ choices, hasRoute, hasPoints = true, lineCount, tagRows }: Parts): ImageLayout {
  const tags = { x: PAPER_LEFT, y: 184 };
  const top = tagRows > 0 ? tags.y + tagsHeight(tagRows) + SPACE_BELOW : 182;
  const [first, ...small] = figuresOf(choices, hasPoints);
  const space = PAPER_RIGHT - PAPER_LEFT;

  // One column of large figures beside the route, or two of smaller ones when there are more. Without a route, they have the full width.
  const isFew = small.length <= 2;
  const size = !hasRoute ? FIGURE_SIZE : isFew ? 76 : 54;
  const inRow = !hasRoute ? IN_ROW : isFew ? 1 : 2;
  const column = !hasRoute ? space / IN_ROW : isFew ? 380 : 270;
  const rowHeight = LABEL + size + (hasRoute && !isFew ? 22 : GAP);
  const rows = rowsOf(small, inRow);
  const height = rows === 0 ? 0 : rows * rowHeight - (rowHeight - LABEL - size);

  const texts = SPACE_BELOW + (lineCount > 0 ? linesHeight(lineCount) + SPACE_BELOW : 0);
  const below = BORDER + texts + (hasRoute ? Math.max(height, LEAST_BOTTOM) : height);
  const left = PAPER_BOTTOM - top - below;
  const line = top + (hasRoute ? Math.min(left, MOST_NUMBER) : left);
  const start = line + BORDER + texts;
  const routeLeft = small.length === 0 ? PAPER_LEFT : PAPER_LEFT + inRow * column + 10;
  return {
    header: headerAt({ x: 140, y: 78 }, choices),
    tags,
    description: { x: PAPER_LEFT, y: line + BORDER + SPACE_BELOW },
    route: hasRoute ? { x: routeLeft, y: start, width: PAPER_RIGHT - routeLeft, height: PAPER_BOTTOM - start } : null,
    big: { figure: first!, space: { x: PAPER_LEFT, y: top, width: space, height: line - top }, isLow: false },
    figures: placeFigures(small, { x: PAPER_LEFT, y: start, size, inRow, column, rowHeight }),
    paper: { top, line },
  };
}

/** What is off leaves no gap: the route, the map and the large figure take the space that is left. */
export const layoutImage = (parts: Parts): ImageLayout => (parts.style === 'raceNumber' ? layoutPaper(parts) : layoutDark(parts));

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
