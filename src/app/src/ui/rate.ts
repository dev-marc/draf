import { useTranslation } from 'react-i18next';
import { rulesOf, speedOf, type ActivityType } from '../core/activityType';
import { DASH, formatPace, formatSpeed } from './format';

/** How fast something was: km/h for a ride and min/km for everything else. The app always calculates with the pace. */
export function useRate(type: ActivityType) {
  const { t, i18n } = useTranslation();
  const isSpeed = rulesOf(type).usesSpeed;
  const unit = t(isSpeed ? 'activity.perHour' : 'activity.perKm');
  const format = (pace: number | null): string => {
    if (!isSpeed) return formatPace(pace);
    const speed = speedOf(pace);
    return speed === null ? DASH : formatSpeed(speed, i18n.language);
  };
  return {
    isSpeed,
    moving: t(isSpeed ? 'activity.movingSpeed' : 'activity.movingPace'),
    average: t(isSpeed ? 'activity.averageSpeed' : 'activity.averagePace'),
    /** For the splits, where the column has no room for a unit. */
    column: t(isSpeed ? 'splits.speed' : 'splits.pace'),
    format,
    figure: (pace: number | null) => ({ value: format(pace), unit: pace === null ? undefined : unit }),
  };
}
