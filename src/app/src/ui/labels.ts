import { useTranslation } from 'react-i18next';
import { findLabel, isStandardLabel, STANDARD_LABELS, type StandardLabel } from '../core/labels';
import { resources } from '../i18n';

const TEXTS = { 'draf:race': 'race', 'draf:recovery': 'recovery' } as const satisfies Record<StandardLabel, string>;

/** Of the standard labels in every language: a runner can type them in both. */
const STANDARD_NAMES = Object.fromEntries(
  STANDARD_LABELS.map((label) => [label, Object.values(resources).map(({ translation }) => translation.labels.standard[TEXTS[label]])]),
) as Record<StandardLabel, string[]>;

export const labelFrom = (text: string, existing: readonly string[]): string | null => findLabel(text, existing, STANDARD_NAMES);

/** Gives a label as the runner sees it. */
export function useLabelName(): (label: string) => string {
  const { t } = useTranslation();
  return (label) => (isStandardLabel(label) ? t(`labels.standard.${TEXTS[label]}`) : label);
}
