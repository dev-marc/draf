import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { toChartRows } from '../../../app/src/core/analysis/chart';
import type { FileAnalysis } from '../lib/analyzeFile';
import { DASH, formatDuration, formatNumber, formatPace, formatStart } from '../lib/format';
import { ElevationChart, PaceChart } from './Charts';
import { RouteMap } from './RouteMap';
import { Splits } from './Splits';

export function Results({ result }: { result: FileAnalysis }) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const rows = useMemo(() => toChartRows(result.points), [result.points]);
  const metres = (value: number | null) => (value === null ? DASH : formatNumber(value, locale));

  const stats: [key: string, value: string, unit: string][] = [
    ['moving', formatDuration(result.movingS), ''],
    ['elapsed', formatDuration(result.elapsedS), ''],
    ['movingPace', formatPace(result.movingPaceSPerKm), t('units.perKm')],
    ['elapsedPace', formatPace(result.elapsedPaceSPerKm), t('units.perKm')],
    ['gain', metres(result.elevationGainM), t('units.m')],
    ['loss', metres(result.elevationLossM), t('units.m')],
  ];

  return (
    <section className="results">
      <div>
        <h2 className="title title--section">{result.name || t('result.untitled')}</h2>
        <p className="muted">{formatStart(result.startedAt, locale)}</p>
      </div>
      <dl className="stats">
        <div className="stat stat--hero">
          <dt>{t('stats.distance')}</dt>
          <dd>
            <span>{formatNumber(result.distanceM / 1000, locale, 2)}</span> <small>{t('units.km')}</small>
          </dd>
        </div>
        {stats.map(([key, value, unit]) => (
          <div className="stat" key={key}>
            <dt>{t(`stats.${key}`)}</dt>
            <dd>
              <span>{value}</span> {value !== DASH && unit && <small>{unit}</small>}
            </dd>
          </div>
        ))}
      </dl>
      <RouteMap points={result.points} />
      <PaceChart rows={rows} />
      <ElevationChart rows={rows} />
      <Splits splits={result.splits} />
      <p className="muted small">
        {t('result.points', {
          used: formatNumber(result.pointCount, locale),
          dropped: formatNumber(result.droppedPointCount, locale),
        })}
      </p>
    </section>
  );
}
