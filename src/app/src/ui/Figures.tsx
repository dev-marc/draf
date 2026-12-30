import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { ActivityType } from '../core/activityType';
import { displayWidth, textWidth } from '../core/shareImage';
import type { Totals } from '../core/statistics';
import { DASH, formatKm, formatSeconds } from './format';
import { useRate } from './rate';
import { Body, Display } from './Text';
import { colors, space } from './tokens';

const SIZE = 20;
/** Of the unit, as a part of the size of the figures. */
const UNIT = 13 / SIZE;
const LARGEST_FONT = 1.3;
/** The same everywhere, so that the figures of all parts are below each other. */
const COLUMNS = [1.25, 1, 0.95] as const;
const GAP = space[2];
/** The sides of the page and of a card, and its border. */
const SIDES = 4 * space[4] + 2;

/** The totals as texts. `rateType` decides on the unit of the pace or speed. */
export function useTotals(rateType: ActivityType) {
  const { t, i18n } = useTranslation();
  const rate = useRate(rateType);
  return ({ distanceM, movingS, paceSPerKm }: Pick<Totals, 'distanceM' | 'movingS' | 'paceSPerKm'>) => {
    const distance = t('record.km', { value: formatKm(distanceM, i18n.language) });
    const time = movingS === null ? DASH : formatSeconds(movingS);
    const { value, unit } = rate.figure(paceSPerKm);
    const spoken = [distance, `${t('activity.movingTime')} ${time}`, [rate.moving, value, unit].filter(Boolean).join(' ')].join(', ');
    return { distance, time, rate: value, unit, spoken };
  };
}

/** Side by side, with the distance in green as in the list of activities. When one of them does not fit, all become smaller. */
export function Figures({ distance, time, rate, unit }: { distance: string; time: string; rate: string; unit: string | undefined }) {
  const { width, fontScale } = useWindowDimensions();
  const room = (width - SIDES - 2 * GAP) / COLUMNS.reduce((sum, part) => sum + part, 0) / Math.min(fontScale, LARGEST_FONT);
  const unitWidth = unit === undefined ? 0 : textWidth(unit) * UNIT;
  const widths = [displayWidth(distance), displayWidth(time), displayWidth(rate) + unitWidth];
  const sizes = widths.map((of, i) => (room * COLUMNS[i]! - (i === 2 && unit !== undefined ? space[1] : 0)) / of);
  const size = Math.min(SIZE, ...sizes);
  return (
    <View style={styles.figures}>
      <View style={styles.distance}><Display size={size} color={colors.limeText} numberOfLines={1}>{distance}</Display></View>
      <View style={styles.time}><Display size={size} numberOfLines={1}>{time}</Display></View>
      <View style={styles.rate}>
        <Display size={size} numberOfLines={1}>{rate}</Display>
        {unit !== undefined && (
          <Body maxFontSizeMultiplier={LARGEST_FONT} numberOfLines={1} style={[styles.unit, { fontSize: size * UNIT, lineHeight: size * 0.9 }]}>{unit}</Body>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  figures: { flexDirection: 'row', alignItems: 'flex-end', gap: GAP },
  distance: { flex: COLUMNS[0] },
  time: { flex: COLUMNS[1] },
  rate: { flex: COLUMNS[2], flexDirection: 'row', alignItems: 'flex-end', gap: space[1] },
  unit: { color: colors.inkMuted },
});
