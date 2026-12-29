/** In the order of the screens. The values are stored and exported: never change one. */
export const GEAR_KINDS = ['shoes', 'bike', 'racebike', 'mountainbike', 'horse', 'buoy', 'other'] as const;
export type GearKind = (typeof GEAR_KINDS)[number];

export const MAX_GEAR_NAME_LENGTH = 30;
export const MAX_START_KM = 999_999;

export type Gear = {
  id: string;
  kind: GearKind;
  /** Null without one: the runner then sees the kind. */
  name: string | null;
  /** Whole kilometres from before Draf. */
  startKm: number;
  /** Cannot be chosen, and is not in the statistics. Activities keep it. */
  isHidden: boolean;
  /** Decides which one counts when files in a backup differ. */
  changedAt: number;
};

/** What the runner fills in. */
export type GearEdit = Pick<Gear, 'id' | 'kind' | 'name' | 'startKm'>;

/** With its finished activities. */
export type GearInfo = Gear & { count: number; distanceM: number };

export const totalOf = ({ startKm, distanceM }: Pick<GearInfo, 'startKm' | 'distanceM'>): number => startKm * 1000 + distanceM;

/** Control characters, line breaks, marks that turn the direction of the text, and halves of a character. A GPX file has commas between keywords. */
const UNWANTED = /[,\u0000-\u001F\u007F-\u009F\u2028\u2029\u202A-\u202E\u2066-\u2069\uD800-\uDFFF]+/gu;
const INVISIBLE = /[\s\u00AD\u200B-\u200F\u2060\u3164\uFE00-\uFE0F\uFEFF]/gu;

/** What is stored of a name that the runner typed, or that came from a file. Null when nothing is left. */
export function cleanGearName(input: string): string | null {
  const text = input.replace(UNWANTED, ' ').replace(/\s+/g, ' ').trim();
  const short = [...text].slice(0, MAX_GEAR_NAME_LENGTH).join('').trim();
  return short.replace(INVISIBLE, '') === '' ? null : short;
}

const isStartKm = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0 && (value as number) <= MAX_START_KM;

/** Nothing typed is 0. Null when it is not a whole number that fits. */
export function parseStartKm(input: string): number | null {
  const text = input.trim();
  if (text === '') return 0;
  return /^\d+$/.test(text) && isStartKm(Number(text)) ? Number(text) : null;
}

/** By kind, and then by name. Those without a name come first. */
export const sortGear = <T extends Gear>(gear: readonly T[]): T[] =>
  [...gear].sort((a, b) =>
    GEAR_KINDS.indexOf(a.kind) - GEAR_KINDS.indexOf(b.kind) || (a.name ?? '').localeCompare(b.name ?? '') || (a.id < b.id ? -1 : 1));

/** From a file. What is wrong never costs the activity. Null when it cannot be known which gear it is. */
export function readGear(value: unknown): Gear | null {
  if (typeof value !== 'object' || value === null) return null;
  const { id, kind, name, startKm, isHidden, changedAt } = value as Record<string, unknown>;
  if (typeof id !== 'string' || id === '' || id.length > 100) return null;
  return {
    id,
    // One that is newer than this version.
    kind: GEAR_KINDS.find((known) => known === kind) ?? 'other',
    name: typeof name === 'string' ? cleanGearName(name) : null,
    startKm: isStartKm(startKm) ? startKm : 0,
    isHidden: isHidden === true,
    changedAt: Number.isSafeInteger(changedAt) && (changedAt as number) > 0 ? (changedAt as number) : 0,
  };
}
