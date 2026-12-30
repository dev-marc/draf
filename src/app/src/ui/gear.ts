import { useTranslation } from 'react-i18next';
import type { Gear, GearInfo } from '../core/gear';
import { store } from '../platform/recorder';

/** Null when it cannot be read. */
export function loadGear(): GearInfo[] | null {
  try {
    return store.listGear();
  } catch {
    return null;
  }
}

/** Gives gear as the runner sees it: its name, or its kind. */
export function useGearName(): (gear: Pick<Gear, 'kind' | 'name'>) => string {
  const { t } = useTranslation();
  return ({ kind, name }) => name ?? t(`gear.kinds.${kind}`);
}
