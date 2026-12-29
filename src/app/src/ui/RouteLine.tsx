import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Polyline, Rect } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import type { Route } from '../core/analysis/route';
import { Muted } from './Page';
import { FinishMark, StartMark } from './RouteMarks';
import { colors, mapColors, space } from './tokens';

/** Units of the drawing. It is about 236 dp high, so 1 dp is about 4 units. */
export const ROUTE_SIZE = 1000;
const DP = 4;

/** The route without a map. */
export function RouteLine({ route, label }: { route: Route; label: string }) {
  const [x, y] = route.start;
  const mark = { stroke: colors.bg, strokeWidth: 2 * DP };
  return (
    <Svg style={styles.fill} viewBox={`0 0 ${ROUTE_SIZE} ${ROUTE_SIZE}`} accessible accessibilityRole="image" accessibilityLabel={label}>
      {route.lines.map((line, i) => (
        <Polyline key={i} points={line} fill="none" stroke={mapColors.line} strokeWidth={3.5 * DP} strokeLinejoin="round" strokeLinecap="round" />
      ))}
      <Rect x={x - 6 * DP} y={y - 6 * DP} width={12 * DP} height={12 * DP} fill={colors.lime} {...mark} />
      <Circle cx={route.finish[0]} cy={route.finish[1]} r={6 * DP} fill={colors.ink} {...mark} />
    </Svg>
  );
}

export function RouteLegend() {
  const { t } = useTranslation();
  return (
    <View style={styles.legend} accessible accessibilityLabel={`${t('route.start')}, ${t('route.finish')}`}>
      <StartMark />
      <Muted small>{t('route.start')}</Muted>
      <View style={styles.legendGap} />
      <FinishMark />
      <Muted small>{t('route.finish')}</Muted>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  legend: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  legendGap: { width: space[1] },
});
