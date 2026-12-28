import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Area, AreaChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { elevationDomain, niceTicks, paceDomain, SPEED_STEPS, speedDomain, toPaceRows, toSpeedRows, type ChartRow } from '../../../app/src/core/analysis/chart';
import { formatNumber, formatPace } from '../lib/format';

function Panel({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <figure className="card chart">
      <figcaption>
        <h3 className="label">{title}</h3>
        {hint && <p className="muted small">{hint}</p>}
      </figcaption>
      {children}
    </figure>
  );
}

const margin = { top: 8, right: 16, bottom: 0, left: 0 };
const tick = { fill: 'var(--ink-muted)', fontSize: 12 };

function useAxis(rows: Pick<ChartRow, 'km'>[]) {
  const { t, i18n } = useTranslation();
  const max = rows.reduce((m, r) => Math.max(m, r.km), 0);
  const km = (value: number, decimals: number) => formatNumber(value, i18n.language, decimals);
  const ticks = niceTicks(0, max, [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100]);
  const decimals = ticks.every((v) => Number.isInteger(v)) ? 0 : 1;
  return {
    t,
    locale: i18n.language,
    x: {
      dataKey: 'km',
      type: 'number' as const,
      domain: [0, max || 1],
      ticks,
      tick,
      stroke: 'var(--line-strong)',
      tickFormatter: (v: number) => `${km(v, decimals)} ${t('units.km')}`,
    },
    tooltip: {
      isAnimationActive: false,
      cursor: { stroke: 'var(--line-strong)' },
      contentStyle: { background: 'var(--surface-raised)', border: '1px solid var(--line-strong)' },
      labelStyle: { color: 'var(--ink-muted)' },
      itemStyle: { color: 'var(--ink)' },
      labelFormatter: (v: unknown) => `${t('charts.distance')}: ${km(Number(v), 2)} ${t('units.km')}`,
    },
  };
}

/** `paceM` is the distance of the pace: 1000 or 100. */
export function PaceChart({ rows: perKm, paceM = 1000 }: { rows: Pick<ChartRow, 'km' | 'pace'>[]; paceM?: number }) {
  const rows = toPaceRows(perKm, paceM);
  const { t, x, tooltip } = useAxis(rows);
  const domain = paceDomain(rows);
  return (
    <Panel title={t(paceM === 100 ? 'charts.pace100' : 'charts.pace')} hint={domain ? t('charts.paceHint') : undefined}>
      {domain ? (
        <ResponsiveContainer width="100%" height={220}>
          <LineChart data={rows} margin={margin}>
            <CartesianGrid stroke="var(--line)" vertical={false} />
            <XAxis {...x} />
            <YAxis
              reversed
              allowDataOverflow
              domain={domain}
              ticks={niceTicks(domain[0], domain[1], [15, 30, 60, 120, 300, 600, 1800])}
              tick={tick}
              stroke="var(--line-strong)"
              width={44}
              tickFormatter={(v: number) => formatPace(v)}
            />
            <Tooltip {...tooltip} formatter={(v) => [`${formatPace(Number(v))} ${t(paceM === 100 ? 'units.per100' : 'units.perKm')}`, t('charts.pace')]} />
            <Line dataKey="pace" stroke="var(--ink)" strokeWidth={2} dot={false} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      ) : (
        <p className="muted">{t('charts.noPace')}</p>
      )}
    </Panel>
  );
}

export function SpeedChart({ rows }: { rows: Pick<ChartRow, 'km' | 'pace'>[] }) {
  const { t, x, tooltip, locale } = useAxis(rows);
  const speeds = toSpeedRows(rows);
  const domain = speedDomain(speeds);
  return (
    <Panel title={t('charts.speed')} hint={domain ? t('charts.speedHint') : undefined}>
      {domain ? (
        <ResponsiveContainer width="100%" height={220}>
          <LineChart data={speeds} margin={margin}>
            <CartesianGrid stroke="var(--line)" vertical={false} />
            <XAxis {...x} />
            <YAxis
              allowDataOverflow
              domain={domain}
              ticks={niceTicks(domain[0], domain[1], SPEED_STEPS)}
              tick={tick}
              stroke="var(--line-strong)"
              width={44}
              tickFormatter={(v: number) => formatNumber(v, locale)}
            />
            <Tooltip {...tooltip} formatter={(v) => [formatNumber(Number(v), locale, 1), t('charts.speed')]} />
            <Line dataKey="speed" stroke="var(--ink)" strokeWidth={2} dot={false} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      ) : (
        <p className="muted">{t('charts.noSpeed')}</p>
      )}
    </Panel>
  );
}

export function ElevationChart({ rows }: { rows: Pick<ChartRow, 'km' | 'ele'>[] }) {
  const { t, x, tooltip, locale } = useAxis(rows);
  const domain = elevationDomain(rows);
  return (
    <Panel title={`${t('charts.elevation')} (${t('units.m')})`}>
      {domain ? (
        <ResponsiveContainer width="100%" height={180}>
          <AreaChart data={rows} margin={margin}>
            <CartesianGrid stroke="var(--line)" vertical={false} />
            <XAxis {...x} />
            <YAxis
              domain={domain}
              ticks={niceTicks(domain[0], domain[1], [5, 10, 20, 50, 100, 200, 500, 1000])}
              tick={tick}
              stroke="var(--line-strong)"
              width={44}
              tickFormatter={(v: number) => formatNumber(v, locale)}
            />
            <Tooltip
              {...tooltip}
              formatter={(v) => [`${formatNumber(Number(v), locale)} ${t('units.m')}`, t('charts.elevation')]}
            />
            <Area
              dataKey="ele"
              baseValue={domain[0]}
              stroke="var(--ink)"
              strokeWidth={2}
              fill="var(--ink-muted)"
              fillOpacity={0.2}
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      ) : (
        <p className="muted">{t('charts.noElevation')}</p>
      )}
    </Panel>
  );
}
