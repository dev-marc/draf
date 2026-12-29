import { useTranslation } from 'react-i18next';
import { totalOf, type Gear, type GearInfo } from '../core/gear';
import { store } from '../platform/recorder';
import { formatGearKm, formatMetres } from './format';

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

/** The total, and how it came about. */
export function useGearFigures(): (gear: GearInfo) => { total: string; about: string } {
  const { t, i18n } = useTranslation();
  return (gear) => {
    const { count, startKm } = gear;
    const activities = count === 0 ? t('gear.noActivities') : count === 1 ? t('statistics.countOne') : t('statistics.count', { count });
    return {
      total: t('record.km', { value: formatGearKm(totalOf(gear), i18n.language) }),
      about: startKm === 0 ? activities : t('gear.withStart', { activities, km: formatMetres(startKm, i18n.language) }),
    };
  };
}
