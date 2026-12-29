/**
 * The labels that Draf comes with, as they are stored and exported: never change one. The runner sees them in the language of the app.
 * Everything else is stored as the runner typed it.
 */
export const STANDARD_LABELS = ['draf:race', 'draf:recovery'] as const;
export type StandardLabel = (typeof STANDARD_LABELS)[number];

export const MAX_LABELS = 3;
export const MAX_LABEL_LENGTH = 20;

/** What the runner can choose from. `count` is the number of activities that have it. */
export type LabelInfo = { label: string; isHidden: boolean; count: number };

/** Control characters, line breaks, marks that turn the direction of the text, and halves of a character. A GPX file has commas between labels. */
const UNWANTED = /[,\u0000-\u001F\u007F-\u009F\u2028\u2029\u202A-\u202E\u2066-\u2069\uD800-\uDFFF]+/gu;
const INVISIBLE = /[\s\u00AD\u200B-\u200F\u2060\u3164\uFE00-\uFE0F\uFEFF]/gu;

/** The same for labels that only differ in capitals. */
export const labelKey = (label: string): string => label.normalize('NFC').toLowerCase();

export const isStandardLabel = (label: string): label is StandardLabel => (STANDARD_LABELS as readonly string[]).includes(label);

/** What is stored of a label that the runner typed, or that came from a file. Null when nothing is left. */
export function cleanLabel(input: string): string | null {
  const text = input.normalize('NFC').replace(UNWANTED, ' ').replace(/\s+/g, ' ').trim();
  const short = [...text].slice(0, MAX_LABEL_LENGTH).join('').trim();
  if (short.replace(INVISIBLE, '') === '') return null;
  return STANDARD_LABELS.find((label) => label === labelKey(short)) ?? short;
}

export const hasLabel = (labels: readonly string[], label: string): boolean => labels.some((other) => labelKey(other) === labelKey(label));

/** The standard ones first, and then the runner's own by alphabet. */
export function sortLabels(labels: readonly string[]): string[] {
  const place = (label: string): number => (isStandardLabel(label) ? STANDARD_LABELS.indexOf(label) : STANDARD_LABELS.length);
  return [...labels].sort((a, b) => place(a) - place(b) || a.localeCompare(b));
}

/** From a file. What is wrong is left out, so that it never costs the activity. */
export function readLabels(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const labels: string[] = [];
  for (const item of value as unknown[]) {
    const label = typeof item === 'string' ? cleanLabel(item) : null;
    if (label !== null && !hasLabel(labels, label)) labels.push(label);
    if (labels.length === MAX_LABELS) break;
  }
  return sortLabels(labels);
}

/**
 * The label that the runner means: one that exists, a standard one in any language, or a new one. `standard` has the names of the standard
 * labels in every language. Null when nothing was typed.
 */
export function findLabel(input: string, existing: readonly string[], standard: Readonly<Record<StandardLabel, readonly string[]>>): string | null {
  const label = cleanLabel(input);
  if (label === null) return null;
  return STANDARD_LABELS.find((of) => hasLabel(standard[of], label)) ?? existing.find((other) => labelKey(other) === labelKey(label)) ?? label;
}
