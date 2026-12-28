import Svg, { ClipPath, Defs, G, Line, Polygon, Polyline, Rect, Text } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import {
  elevationDomain, niceTicks, paceDomain, SPEED_STEPS, speedDomain, toLines, toPaceRows, toSpeedRows, type ChartRow,
} from '../core/analysis/chart';
import { formatMetres, formatPace } from './format';
import { Card, Muted } from './Page';
import { Label } from './Text';
import { colors, fonts } from './tokens';

const WIDTH = 300;
const HEIGHT = 150;
/** The area for the line; the labels are left of it and below it. */
const AREA = { left: 40, right: 294, top: 14, bottom: 124 };

const KM_STEPS = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100];
const PACE_STEPS = [15, 30, 60, 120, 300, 600, 1800];
const METRE_STEPS = [5, 10, 20, 50, 100, 200, 500, 1000];

const text = { fontFamily: fonts.sans, fontSize: 12, fontWeight: '500', fill: colors.inkMuted } as const;

type Props<K extends string> = {
  id: string;
  label: string;
  rows: ({ km: number } & Record<K, number | null>)[];
  value: K;
  domain: [number, number];
  steps: number[];
  format: (value: number) => string;
  /** The lowest value is at the top. */
  reversed?: boolean;
  filled?: boolean;
};

function Chart<K extends string>({
  id, label, rows, value, domain: [low, high], steps, format, reversed = false, filled = false,
}: Props<K>) {
  const { t, i18n } = useTranslation();
  const maxKm = rows.reduce((max, row) => Math.max(max, row.km), 0);
  const kmTicks = niceTicks(0, maxKm, KM_STEPS);
  const decimals = kmTicks.every(Number.isInteger) ? 0 : 1;
  const km = new Intl.NumberFormat(i18n.language, { minimumFractionDigits: decimals, maximumFractionDigits: decimals });

  const x = (distance: number) => AREA.left + (distance / (maxKm || 1)) * (AREA.right - AREA.left);
  const y = (v: number) => {
    const part = (v - low) / (high - low);
    return AREA.bottom - (reversed ? 1 - part : part) * (AREA.bottom - AREA.top);
  };
  const lines = toLines(rows, value).map((line) => ({
    from: x(line[0]!.km),
    to: x(line.at(-1)!.km),
    points: line.map((p) => `${x(p.km).toFixed(1)},${y(p.value).toFixed(1)}`).join(' '),
  }));

  return (
    <Svg
      width="100%"
      style={{ aspectRatio: WIDTH / HEIGHT }}
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
    >
      <Defs>
        <ClipPath id={id}>
          <Rect x={AREA.left} y={AREA.top} width={AREA.right - AREA.left} height={AREA.bottom - AREA.top} />
        </ClipPath>
      </Defs>
      {niceTicks(low, high, steps).map((tick) => (
        <G key={tick}>
          <Line x1={AREA.left} x2={AREA.right} y1={y(tick)} y2={y(tick)} stroke={colors.line} />
          <Text {...text} x={AREA.left - 6} y={y(tick) + 4} textAnchor="end">
            {format(tick)}
          </Text>
        </G>
      ))}
      {kmTicks.map((tick) => (
        <Text key={tick} {...text} x={x(tick)} y={HEIGHT - 4} textAnchor={tick === 0 ? 'start' : x(tick) > AREA.right - 14 ? 'end' : 'middle'}>
          {t('record.km', { value: km.format(tick) })}
        </Text>
      ))}
      <G clipPath={`url(#${id})`}>
        {lines.map(({ from, to, points }) => (
          <G key={from}>
            {filled && (
              <Polygon
                points={`${from.toFixed(1)},${AREA.bottom} ${points} ${to.toFixed(1)},${AREA.bottom}`}
                fill={colors.inkMuted}
                fillOpacity={0.2}
              />
            )}
            <Polyline points={points} fill="none" stroke={colors.ink} strokeWidth={2} strokeLinejoin="round" />
          </G>
        ))}
      </G>
    </Svg>
  );
}

/** `paceM` is the distance of the pace: 1000 or 100. */
export function PaceChart({ rows: perKm, paceM }: { rows: ChartRow[]; paceM: number }) {
  const { t } = useTranslation();
  const rows = toPaceRows(perKm, paceM);
  const domain = paceDomain(rows);
  return (
    <Card>
      <Label accessibilityRole="header">{t(paceM === 100 ? 'charts.pace100' : 'charts.pace')}</Label>
      {domain ? (
        <>
          <Muted small>{t('charts.paceHint')}</Muted>
          <Chart id="pace" label={t('charts.paceAlt')} rows={rows} value="pace" domain={domain} steps={PACE_STEPS} format={formatPace} reversed />
        </>
      ) : (
        <Muted>{t('charts.noPace')}</Muted>
      )}
    </Card>
  );
}

export function SpeedChart({ rows }: { rows: ChartRow[] }) {
  const { t, i18n } = useTranslation();
  const speeds = toSpeedRows(rows);
  const domain = speedDomain(speeds);
  return (
    <Card>
      <Label accessibilityRole="header">{t('charts.speed')}</Label>
      {domain ? (
        <>
          <Muted small>{t('charts.speedHint')}</Muted>
          <Chart
            id="speed" label={t('charts.speedAlt')} rows={speeds} value="speed" domain={domain} steps={SPEED_STEPS}
            format={(v) => formatMetres(v, i18n.language)}
          />
        </>
      ) : (
        <Muted>{t('charts.noSpeed')}</Muted>
      )}
    </Card>
  );
}

/** Only for a run with altitude data. */
export function ElevationChart({ rows }: { rows: ChartRow[] }) {
  const { t, i18n } = useTranslation();
  const domain = elevationDomain(rows);
  if (!domain) return null;
  return (
    <Card>
      <Label accessibilityRole="header">{t('charts.elevation')}</Label>
      <Chart
        id="elevation"
        label={t('charts.elevationAlt')}
        rows={rows}
        value="ele"
        domain={domain}
        steps={METRE_STEPS}
        format={(v) => formatMetres(v, i18n.language)}
        filled
      />
    </Card>
  );
}
