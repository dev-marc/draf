import { useTranslation } from 'react-i18next';
import { rulesOf, speedOf, type ActivityType } from '../core/activityType';
import { DASH, formatPace, formatSpeed } from './format';

/** How fast something was: km/h for a ride and for other activities, min/100 m for a swim, and min/km for everything else. The app always calculates with the pace per kilometre. */
export function useRate(type: ActivityType) {
  const { t, i18n } = useTranslation();
  const { usesSpeed: isSpeed, paceM } = rulesOf(type);
  const unit = t(isSpeed ? 'activity.perHour' : paceM === 100 ? 'activity.per100' : 'activity.perKm');
  const format = (pace: number | null): string => {
    if (!isSpeed) return formatPace(pace === null ? null : (pace * paceM) / 1000);
    const speed = speedOf(pace);
    return speed === null ? DASH : formatSpeed(speed, i18n.language);
  };
  return {
    unit,
    /** For the sentence that a screen reader reads in the list. */
    listLabel: isSpeed ? 'list.openLabelSpeed' : paceM === 100 ? 'list.openLabel100' : 'list.openLabel',
    current: t(isSpeed ? 'record.currentSpeed' : 'record.currentPace'),
    /** With less room than on the other screens. */
    averageShort: t(isSpeed ? 'record.averageSpeed' : 'record.averagePace'),
    moving: t(isSpeed ? 'activity.movingSpeed' : 'activity.movingPace'),
    average: t(isSpeed ? 'activity.averageSpeed' : 'activity.averagePace'),
    /** For the splits, where the column has no room for a unit. */
    column: t(isSpeed ? 'splits.speed' : paceM === 100 ? 'splits.pace100' : 'splits.pace'),
    format,
    figure: (pace: number | null) => ({ value: format(pace), unit: pace === null ? undefined : unit }),
  };
}
