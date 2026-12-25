import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { paceSPerKm, type Split } from '../../../app/src/core/analysis/analyze';
import { routePoints, type SharedRun } from '../../../app/src/core/sharing/payload';
import { ElevationChart, PaceChart } from '../../src/components/Charts';
import { RouteMap } from '../../src/components/RouteMap';
import { DASH, formatDuration, formatNumber, formatPace } from '../../src/lib/format';

function Figures({ run }: { run: SharedRun }) {
  const { t, i18n } = useTranslation();
  const metres = (value: number | null) => (value === null ? DASH : formatNumber(value, i18n.language));
  const figures: [key: string, value: string, unit?: string][] = [
    ['distance', `${formatNumber(run.distanceM / 1000, i18n.language, 2)} ${t('units.km')}`],
    ['time', formatDuration(run.elapsedS)],
    ['movingTime', formatDuration(run.movingS)],
    ['pace', formatPace(run.paceSPerKm), t('units.perKm')],
    ['movingPace', formatPace(run.movingPaceSPerKm), t('units.perKm')],
    ['gain', metres(run.elevationGainM), t('units.m')],
    ['loss', metres(run.elevationLossM), t('units.m')],
  ];
  return (
    <dl className="card figures">
      {figures.map(([key, value, unit]) => (
        <div className="figure" key={key}>
          <dt>{t(`figures.${key}`)}</dt>
          <dd>
            <span>{value}</span> {unit && value !== DASH && <small>{unit}</small>}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function Splits({ splits }: { splits: Split[] }) {
  const { t, i18n } = useTranslation();
  return (
    <div className="card">
      <h3 className="label" id="splits-title">{t('splits.title')}</h3>
      {splits.length === 0 ? (
        <p className="muted">{t('splits.none')}</p>
      ) : (
        <table className="splits" aria-labelledby="splits-title">
          <thead>
            <tr>
              <th scope="col">{t('splits.km')}</th>
              <th scope="col">{t('figures.time')}</th>
              <th scope="col">{t('figures.pace')}</th>
              <th scope="col">{t('splits.climb')}</th>
            </tr>
          </thead>
          <tbody>
            {splits.map(({ index, distanceM, durationS, elevationGainM }) => (
              <tr key={index}>
                {/* The last split can be shorter than a kilometre; it then shows its distance. */}
                <th scope="row">
                  {Math.round(distanceM) >= 1000 ? index : formatNumber(distanceM / 1000, i18n.language, 2)}
                </th>
                <td>{formatDuration(durationS)}</td>
                <td>{formatPace(paceSPerKm(durationS, distanceM))}</td>
                <td>{elevationGainM === null ? DASH : `${formatNumber(elevationGainM, i18n.language)} ${t('units.m')}`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

export function Run({ run }: { run: SharedRun }) {
  const { t } = useTranslation();
  const points = useMemo(() => routePoints(run.route), [run]);
  return (
    <>
      <h2 className="title title--section">{t('run.title')}</h2>
      <div className="columns">
        <div className="column">
          <Figures run={run} />
          <Splits splits={run.splits} />
        </div>
        <div className="column">
          <RouteMap points={points} />
          <PaceChart rows={run.chart} />
          <ElevationChart rows={run.chart} />
        </div>
      </div>
    </>
  );
}
