import { useRef, useState } from 'react';
import { StyleSheet, View, type GestureResponderEvent } from 'react-native';
import Svg, { Circle, G, Line, Polyline, Text } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { axisStep, startOf, weekOf, type ChartPoint, type Unit } from '../core/statistics';
import { DASH, formatKm, formatMonth, formatMonthName, formatScale, formatSeconds } from './format';
import { Body, Label } from './Text';
import { colors, fonts, space } from './tokens';
import { UnitSwitch } from './UnitSwitch';

const WIDTH = 300;
const HEIGHT = 138;
const AREA = { left: 34, right: 268, top: 10, bottom: 110 };
/** Between the scales and the first and last point. */
const INSET = 8;
const STEPS = 3;
const MOST_DOTS = 24;
const HOUR = 3600;

const DISTANCE = { stroke: colors.limeText } as const;
const TIME = { stroke: colors.ink, strokeDasharray: '5 3' } as const;
const text = { fontFamily: fonts.sans, fontSize: 12, fill: colors.inkMuted } as const;

/** Without words of its own for a screen reader: the chart has a description. */
const Key = ({ line, strong, children }: { line: typeof DISTANCE | typeof TIME; strong: boolean; children: string }) => (
  <View style={styles.key}>
    <Svg width={22} height={4}><Line x1={0} x2={22} y1={2} y2={2} strokeWidth={3} {...line} /></Svg>
    <Body style={[styles.keyText, strong && styles.strong]}>{children}</Body>
  </View>
);

/** The distance and moving time of each month or week. A tap shows the figures of the nearest one, and a tap on the same one hides them. */
export function TotalsChart({ points, unit, onUnit }: { points: ChartPoint[]; unit: Unit; onUnit: (unit: Unit) => void }) {
  const { t, i18n } = useTranslation();
  const width = useRef(0);
  const [chosen, setChosen] = useState<number | null>(null);
  const language = i18n.language;
  const selected = chosen === null ? undefined : points.find(({ period }) => period === chosen);

  const count = points.length;
  const x = (i: number) => (count === 1 ? (AREA.left + AREA.right) / 2 : AREA.left + INSET + ((AREA.right - AREA.left - 2 * INSET) * i) / (count - 1));
  const y = (part: number) => AREA.bottom - part * (AREA.bottom - AREA.top);
  const km = (point: ChartPoint) => point.distanceM / 1000;
  const hours = (point: ChartPoint) => (point.movingS ?? 0) / HOUR;
  const highest = (of: (point: ChartPoint) => number) => points.reduce((max, point) => Math.max(max, of(point)), 0);
  const kmStep = axisStep(highest(km), STEPS);
  const hourStep = axisStep(highest(hours), STEPS);
  const kmY = (point: ChartPoint) => y(km(point) / (kmStep * STEPS));
  const hourY = (point: ChartPoint) => y(hours(point) / (hourStep * STEPS));
  const line = (of: (point: ChartPoint) => number) => points.map((point, i) => `${x(i).toFixed(1)},${of(point).toFixed(1)}`).join(' ');

  const tick = ({ period }: ChartPoint): string => {
    const short = (year: number) => String(year % 100).padStart(2, '0');
    if (unit === 'week') {
      const { number, year } = weekOf(period);
      return t('statistics.chart.weekTick', { week: number, year: short(year) });
    }
    const start = startOf('month', period);
    return t('statistics.chart.monthTick', { month: formatMonthName(start, language), year: short(new Date(start).getUTCFullYear()) });
  };
  const nameOf = ({ period }: ChartPoint): string => {
    if (unit === 'month') return formatMonth(startOf('month', period), language);
    const { number, year } = weekOf(period);
    return t('statistics.weekOfYear', { week: number, year });
  };

  function touch({ nativeEvent }: GestureResponderEvent): void {
    if (width.current === 0) return;
    const at = (nativeEvent.locationX / width.current) * WIDTH;
    const i = count === 1 ? 0 : Math.round(((at - AREA.left - INSET) / (AREA.right - AREA.left - 2 * INSET)) * (count - 1));
    const { period } = points[Math.min(count - 1, Math.max(0, i))]!;
    setChosen(period === chosen ? null : period);
  }

  function chooseUnit(next: Unit): void {
    // A month and a week have different numbers.
    if (next !== unit) setChosen(null);
    onUnit(next);
  }

  return (
    <View style={styles.card}>
      <View style={styles.heading}>
        {/* The description of the chart says this too. */}
        <Label maxFontSizeMultiplier={1.3} style={styles.title} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {selected ? nameOf(selected) : t(unit === 'week' ? 'statistics.chart.week' : 'statistics.chart.month')}
        </Label>
        <UnitSwitch unit={unit} onChoose={chooseUnit} />
      </View>
      <View
        style={styles.chart} accessible accessibilityRole="image" testID="totalsChart"
        accessibilityLabel={t(unit === 'week' ? 'statistics.chart.altWeek' : 'statistics.chart.altMonth')}
      >
        <View style={styles.keys}>
          <Key line={DISTANCE} strong={!!selected}>
            {selected ? t('record.km', { value: formatKm(selected.distanceM, language) }) : t('statistics.chart.distance')}
          </Key>
          <Key line={TIME} strong={!!selected}>
            {!selected ? t('statistics.chart.time') : selected.movingS === null ? DASH : formatSeconds(selected.movingS)}
          </Key>
        </View>
        <View
          testID="totalsChartArea" onLayout={({ nativeEvent }) => { width.current = nativeEvent.layout.width; }}
          onStartShouldSetResponder={() => true} onResponderRelease={touch}
        >
          {/* The touch is for the view around it, which knows where it was. */}
          <View pointerEvents="none">
            <Svg width="100%" style={{ aspectRatio: WIDTH / HEIGHT }} viewBox={`0 0 ${WIDTH} ${HEIGHT}`}>
              {Array.from({ length: STEPS + 1 }, (_, i) => (
                <G key={i}>
                  <Line x1={AREA.left} x2={AREA.right} y1={y(i / STEPS)} y2={y(i / STEPS)} stroke={colors.line} />
                  <Text {...text} x={AREA.left - 6} y={y(i / STEPS) + 4} textAnchor="end">{formatScale(i * kmStep, language)}</Text>
                  <Text {...text} x={AREA.right + 6} y={y(i / STEPS) + 4}>{formatScale(i * hourStep, language)}</Text>
                </G>
              ))}
              {[...new Set([0, Math.floor((count - 1) / 2), count - 1])].map((i) => (
                <Text key={i} {...text} x={x(i)} y={HEIGHT - 8} textAnchor={count === 1 ? 'middle' : i === 0 ? 'start' : i === count - 1 ? 'end' : 'middle'}>
                  {tick(points[i]!)}
                </Text>
              ))}
              {selected && (
                <Line x1={x(points.indexOf(selected))} x2={x(points.indexOf(selected))} y1={AREA.top} y2={AREA.bottom} stroke={colors.lineStrong} />
              )}
              <Polyline points={line(kmY)} fill="none" strokeWidth={2} strokeLinejoin="round" {...DISTANCE} />
              <Polyline points={line(hourY)} fill="none" strokeWidth={2} strokeLinejoin="round" {...TIME} />
              {points.map((point, i) => (count <= MOST_DOTS || point === selected) && (
                <G key={point.period} stroke={colors.surface} strokeWidth={1.5}>
                  <Circle cx={x(i)} cy={kmY(point)} r={point === selected ? 5 : 3} fill={colors.limeText} />
                  <Circle cx={x(i)} cy={hourY(point)} r={point === selected ? 5 : 3} fill={colors.ink} />
                </G>
              ))}
            </Svg>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    paddingHorizontal: space[3], paddingBottom: space[1],
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line,
  },
  heading: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  // The switch has more space above it than below it.
  title: { flex: 1, paddingTop: space[3], paddingBottom: space[2] },
  chart: { gap: 6 },
  keys: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space[4], rowGap: space[1] },
  key: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  keyText: { fontSize: 13, lineHeight: 18 },
  strong: { fontWeight: '800' },
});
