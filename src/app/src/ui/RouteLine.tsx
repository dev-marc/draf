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
export function RouteLine({ route, gone = [], label }: { route: Route; /** Lines of what will be deleted. */ gone?: string[]; label: string }) {
  const [x, y] = route.start;
  const mark = { stroke: colors.bg, strokeWidth: 2 * DP };
  return (
    <Svg style={styles.fill} viewBox={`0 0 ${ROUTE_SIZE} ${ROUTE_SIZE}`} accessible accessibilityRole="image" accessibilityLabel={label}>
      {gone.map((line, i) => (
        <Polyline
          key={`gone-${i}`} testID="gone" points={line} fill="none" stroke={mapColors.gone} strokeWidth={3.5 * DP} strokeLinejoin="round" strokeLinecap="round"
          strokeDasharray={[0.1, 7 * DP]}
        />
      ))}
      {route.lines.map((line, i) => (
        <Polyline key={i} points={line} fill="none" stroke={mapColors.line} strokeWidth={3.5 * DP} strokeLinejoin="round" strokeLinecap="round" />
      ))}
      <Rect x={x - 6 * DP} y={y - 6 * DP} width={12 * DP} height={12 * DP} fill={colors.lime} {...mark} />
      <Circle cx={route.finish[0]} cy={route.finish[1]} r={6 * DP} fill={colors.ink} {...mark} />
    </Svg>
  );
}

type LegendProps = { finish?: string; /** What the dotted line is. Without it, there is none. */ gone?: string | undefined };

export function RouteLegend({ finish, gone }: LegendProps) {
  const { t } = useTranslation();
  const end = finish ?? t('route.finish');
  return (
    <View style={styles.legend} accessible accessibilityLabel={[t('route.start'), end, gone].filter(Boolean).join(', ')}>
      <StartMark />
      <Muted small>{t('route.start')}</Muted>
      <View style={styles.legendGap} />
      <FinishMark />
      <Muted small>{end}</Muted>
      {gone !== undefined && (
        <>
          <View style={styles.legendGap} />
          <View style={styles.dots}>{[0, 1, 2].map((n) => <View key={n} style={styles.dot} />)}</View>
          <Muted small>{gone}</Muted>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space[2] },
  legendGap: { width: space[1] },
  dots: { flexDirection: 'row', gap: 4 },
  dot: { width: 4, height: 4, borderRadius: 2, backgroundColor: colors.danger },
});
