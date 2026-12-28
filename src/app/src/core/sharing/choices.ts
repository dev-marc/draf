/** What a runner can put in a shared image or link, in the order of the screen. */
export const SHARE_PARTS = ['date', 'name', 'description', 'map', 'distance', 'moving', 'time', 'elevation', 'total'] as const;
export type SharePart = (typeof SHARE_PARTS)[number];
export type ShareChoices = Record<SharePart, boolean>;

/** Kept for the next run. The map is not: it starts at the setting of the app. */
export type KeptPart = Exclude<SharePart, 'map'>;

export const FIRST_CHOICES: Readonly<Record<KeptPart, boolean>> = {
  date: true, name: true, description: true, distance: true, moving: true, time: false, elevation: false, total: false,
};

const FIGURES: readonly SharePart[] = ['distance', 'moving', 'elevation', 'total'];

/** Something must be left to share. */
export const isLastFigure = (choices: ShareChoices, part: SharePart): boolean =>
  choices[part] && FIGURES.includes(part) && FIGURES.filter((figure) => choices[figure]).length === 1;

/** What can be shared of this run. Without altitude data there is no elevation, but still at least one figure. */
export function choicesFor(all: ShareChoices, { hasElevation, hasDescription }: { hasElevation: boolean; hasDescription: boolean }): ShareChoices {
  const choices = { ...all, description: all.description && hasDescription };
  if (hasElevation) return choices;
  const others = { ...choices, elevation: false };
  return FIGURES.some((figure) => others[figure]) ? others : { ...others, distance: true };
}

/** Without the distance or a time, splits and charts would still show what the runner turned off. */
export const showsPace = ({ distance, moving, total }: ShareChoices): boolean => distance && (moving || total);
export const showsHeights = ({ distance, elevation }: ShareChoices): boolean => distance && elevation;
