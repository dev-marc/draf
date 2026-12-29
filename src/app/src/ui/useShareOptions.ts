import { useMemo, useState } from 'react';
import type { Analysis } from '../core/analysis/analyze';
import { choicesFor, type ShareChoices, type SharePart } from '../core/sharing/choices';
import { DEFAULT_TRIM_M, hasLine, trimRoute, type TrimExtra, type TrimmedRoute } from '../core/sharing/trim';
import type { RunSummary } from '../core/types';
import { trimExtraFor } from '../platform/trimExtra';
import { keepChoice, loadChoices } from './shareChoices';
import type { PanelOptions } from './SharePanel';

function loadExtra(runId: string): TrimExtra {
  try {
    return trimExtraFor(runId);
  } catch {
    // Storage is full. Then the most that can be cut.
    return { start: 1, finish: 1 };
  }
}

type ShareOptions = {
  choices: ShareChoices;
  /** What is cut off at each end. Null when the runner turned that off. */
  trimM: number | null;
  parts: TrimmedRoute;
  /** For the panel in which the runner changes them. */
  panel: PanelOptions;
};

/** What the runner shares of an activity in an image. */
export function useShareOptions(run: RunSummary, analysis: Analysis): ShareOptions {
  // Always on at first, whatever the runner chose the last time.
  const [trims, setTrims] = useState(true);
  const [metres, setMetres] = useState<number>(DEFAULT_TRIM_M);
  const [extra] = useState(() => loadExtra(run.id));
  const hasElevation = analysis.elevationGainM !== null;
  const hasDescription = run.description !== null;
  const hasLabels = run.labels.length > 0;
  const hasGear = run.gear !== null;
  // Only a choice that the runner changes here is kept, so those for elevation, the gear, the labels and the description stay for other runs.
  const [choices, setChoices] = useState(() => choicesFor(loadChoices(), { hasElevation, hasDescription, hasLabels, hasGear }));
  const trimM = trims ? metres : null;
  const parts = useMemo(() => trimRoute(analysis.points, trimM, extra), [analysis, trimM, extra]);

  function choose(part: SharePart, on: boolean): void {
    setChoices((now) => ({ ...now, [part]: on }));
    keepChoice(part, on);
  }

  return {
    choices, trimM, parts,
    panel: {
      type: run.type, choices, onChange: choose, trims, onTrims: setTrims, metres, onMetres: setMetres, hasElevation, hasDescription, hasLabels, hasGear,
    },
  };
}

/** Why the route is not shared, as a key of the texts. Null when it is. */
export const whyNoRoute = ({ trimM, parts }: ShareOptions): 'route.none' | 'share.tooShort' | null =>
  hasLine(parts.visible) ? null : trimM === null ? 'route.none' : 'share.tooShort';
