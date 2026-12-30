/** What a runner can put in a shared image, in the order of the screen. */
export const SHARE_PARTS = ['date', 'name', 'gear', 'labels', 'description', 'map', 'distance', 'moving', 'time', 'elevation', 'total'] as const;
export type SharePart = (typeof SHARE_PARTS)[number];
export type ShareChoices = Record<SharePart, boolean>;

/** Kept for the next run. The map is not: it starts at the setting of the app. */
export type KeptPart = Exclude<SharePart, 'map'>;

export const FIRST_CHOICES: Readonly<Record<KeptPart, boolean>> = {
  date: true, name: true, gear: true, labels: true, description: true, distance: true, moving: true, time: false, elevation: false, total: false,
};

const FIGURES: readonly SharePart[] = ['distance', 'moving', 'elevation', 'total'];

/** Something must be left to share. */
export const isLastFigure = (choices: ShareChoices, part: SharePart): boolean =>
  choices[part] && FIGURES.includes(part) && FIGURES.filter((figure) => choices[figure]).length === 1;

/** What can be shared of this run. Without gear, labels or a description there is nothing of them. Without altitude data there is no elevation, but still at least one figure. Without GPS points there is only the total time. */
export function choicesFor(
  all: ShareChoices,
  { hasElevation, hasDescription, hasLabels, hasGear, hasPoints = true }:
  { hasElevation: boolean; hasDescription: boolean; hasLabels: boolean; hasGear: boolean; hasPoints?: boolean },
): ShareChoices {
  const choices = { ...all, description: all.description && hasDescription, labels: all.labels && hasLabels, gear: all.gear && hasGear };
  if (!hasPoints) return { ...choices, map: false, distance: false, moving: false, elevation: false, total: true };
  if (hasElevation) return choices;
  const others = { ...choices, elevation: false };
  return FIGURES.some((figure) => others[figure]) ? others : { ...others, distance: true };
}
