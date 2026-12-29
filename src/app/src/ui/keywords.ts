import type { RunSummary } from '../core/types';
import { useGearName } from './gear';
import { useLabelName } from './labels';

/** Gives what is in the GPX file of an activity besides its name, as the runner sees it. */
export function useKeywords(): (run: Pick<RunSummary, 'labels' | 'gear'>) => string[] {
  const labelName = useLabelName();
  const gearName = useGearName();
  return ({ labels, gear }) => [...labels.map(labelName), ...(gear ? [gearName(gear)] : [])];
}
