import { useMemo, useState } from 'react';
import type { Analysis } from '../core/analysis/analyze';
import { canHaveMap, FIRST_STYLE, stylesFor, type ImageStyle } from '../core/imageStyle';
import { choicesFor, type ShareChoices, type SharePart } from '../core/sharing/choices';
import { DEFAULT_TRIM_M, hasLine, trimRoute, type TrimExtra, type TrimmedRoute } from '../core/sharing/trim';
import type { RunSummary } from '../core/types';
import { trimExtraFor } from '../platform/trimExtra';
import { keepChoice, keepStyle, loadChoices, loadStyle } from './shareChoices';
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
  style: ImageStyle;
  /** What the runner can choose from. */
  styles: readonly ImageStyle[];
  onStyle: (style: ImageStyle) => void;
  /** What is in the image. Never a map in a style without one, whatever the switch says in the other styles. */
  choices: ShareChoices;
  /** What is cut off at each end. Null when the runner turned that off. */
  trimM: number | null;
  parts: TrimmedRoute;
  /** For the panel in which the runner changes them. */
  panel: PanelOptions;
};

/** What the runner shares of an activity in an image. */
export function useShareOptions(run: RunSummary, analysis: Analysis, hasImages: boolean): ShareOptions {
  // Always on at first, whatever the runner chose the last time.
  const [trims, setTrims] = useState(true);
  const [metres, setMetres] = useState<number>(DEFAULT_TRIM_M);
  const [extra] = useState(() => loadExtra(run.id));
  const hasElevation = analysis.elevationGainM !== null;
  const hasDescription = run.description !== null;
  const hasLabels = run.labels.length > 0;
  const hasGear = run.gear !== null;
  const hasPoints = analysis.points.length > 0;
  // Only a choice that the runner changes here is kept, so those for elevation, the gear, the labels and the description stay for other runs.
  const [chosen, setChosen] = useState(() => choicesFor(loadChoices(), { hasElevation, hasDescription, hasLabels, hasGear, hasPoints }));
  const styles = useMemo(() => stylesFor(hasImages), [hasImages]);
  const [chosenStyle, setStyle] = useState(loadStyle);
  // The style with an image comes back with the next activity that has one.
  const style = styles.includes(chosenStyle) ? chosenStyle : FIRST_STYLE;
  const hasMap = canHaveMap(style) && hasPoints;
  const choices = useMemo(() => ({ ...chosen, map: chosen.map && hasMap }), [chosen, hasMap]);
  const trimM = trims ? metres : null;
  const parts = useMemo(() => trimRoute(analysis.points, trimM, extra), [analysis, trimM, extra]);

  function choose(part: SharePart, on: boolean): void {
    setChosen((now) => ({ ...now, [part]: on }));
    keepChoice(part, on);
  }

  function onStyle(next: ImageStyle): void {
    setStyle(next);
    keepStyle(next);
  }

  return {
    style, styles, onStyle, choices, trimM, parts,
    panel: {
      type: run.type, choices, onChange: choose, trims, onTrims: setTrims, metres, onMetres: setMetres, hasElevation, hasDescription, hasLabels, hasGear, hasMap, hasPoints,
    },
  };
}

/** Why the route is not shared, as a key of the texts. Null when it is. */
export const whyNoRoute = ({ trimM, parts, panel }: ShareOptions): 'route.none' | 'share.tooShort' | null =>
  hasLine(parts.visible) ? null : trimM === null || !panel.hasPoints ? 'route.none' : 'share.tooShort';
