import { rulesOf } from './activityType';
import type { RunSummary } from './types';

export const MAX_NAME_LENGTH = 60;
export const MAX_DESCRIPTION_LENGTH = 500;

/** By the local hour from which they count. The last word follows the type of activity. The same in every language. Never change one: runs would get another name. */
const NAMES: readonly (readonly [from: number, names: readonly string[]])[] = [
  [22, ['Midnight Run', 'Moonlight Run', 'Owl Run', 'Starlight Run']],
  [18, ['Sunset Run', 'Evening Run', 'Twilight Run', 'Unwind Run']],
  [14, ['Afternoon Run', 'Daylight Run', 'Escape Run', 'Cruise Run']],
  [12, ['Lunch Run', 'Noon Run', 'Sandwich Run', 'Recharge Run']],
  [9, ['Morning Run', 'Coffee Run', 'Fresh Run', 'Kickstart Run']],
  [5, ['Sunrise Run', 'Rooster Run', 'Dawn Run', 'Espresso Run']],
];
const NIGHT = NAMES[0]!;

/** Spreads ids evenly over the names (FNV-1a, with a last mix because only the lowest bits count). */
function hash(text: string): number {
  let value = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) value = Math.imul(value ^ text.charCodeAt(i), 0x01000193);
  value = Math.imul(value ^ (value >>> 16), 0x45d9f3b);
  return (value ^ (value >>> 16)) >>> 0;
}

/** The name from Draf. It looks random, but follows from the run, so it is the same after restoring on another phone. */
export function defaultName({ id, type, startedAt, utcOffsetMin }: Pick<RunSummary, 'id' | 'type' | 'startedAt' | 'utcOffsetMin'>): string {
  const hour = new Date(startedAt + utcOffsetMin * 60_000).getUTCHours();
  const [, names] = NAMES.find(([from]) => hour >= from) ?? NIGHT;
  return names[hash(id) % names.length]!.replace(/Run$/, rulesOf(type).word);
}

export const nameOf = (run: Pick<RunSummary, 'id' | 'type' | 'startedAt' | 'utcOffsetMin' | 'name'>): string => run.name ?? defaultName(run);

/** Control characters, line breaks, marks that turn the direction of the text, and halves of a character. */
const UNWANTED = /[\u0000-\u001F\u007F-\u009F\u2028\u2029\u202A-\u202E\u2066-\u2069\uD800-\uDFFF]+/gu;
/** Characters that nobody can see. They are fine within a name, for example in an emoji. */
const INVISIBLE = /[\s\u00AD\u200B-\u200F\u2060\u3164\uFE00-\uFE0F\uFEFF]/gu;

const isBlank = (text: string): boolean => text.replace(INVISIBLE, '') === '';

/** What is stored of a name that the runner typed, or that came from a file. Null when nothing is left. */
export function cleanName(input: string): string | null {
  const text = input.replace(UNWANTED, ' ').replace(/ {2,}/g, ' ').trim();
  const short = [...text].slice(0, MAX_NAME_LENGTH).join('').trim();
  return isBlank(short) ? null : short;
}

/** The same for a description, which can have more than one line. */
export function cleanDescription(input: string): string | null {
  const lines = input.replace(/\r\n?|[\u2028\u2029]/g, '\n').split('\n').map((line) => line.replace(UNWANTED, ' ').trimEnd());
  // More empty lines would only make the page long.
  const text = lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  const short = [...text].slice(0, MAX_DESCRIPTION_LENGTH).join('').trim();
  return isBlank(short) ? null : short;
}
