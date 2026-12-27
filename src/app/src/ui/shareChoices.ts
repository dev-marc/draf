import { FIRST_CHOICES, type KeptPart, type ShareChoices, type SharePart } from '../core/sharing/choices';
import { store } from '../platform/recorder';
import { mapSetting } from './mapSetting';

/** As the last time, except the map. */
export function loadChoices(): ShareChoices {
  const kept = { ...FIRST_CHOICES };
  try {
    for (const part of Object.keys(FIRST_CHOICES) as KeptPart[]) kept[part] = store.sharesPart(part) ?? FIRST_CHOICES[part];
  } catch {
    return { ...FIRST_CHOICES, map: mapSetting() };
  }
  return { ...kept, map: mapSetting() };
}

export function keepChoice(part: SharePart, on: boolean): void {
  if (part === 'map') return;
  try {
    store.setSharesPart(part, on);
  } catch {
    // Storage is full: the choice then lasts for this visit.
  }
}
