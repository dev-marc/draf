import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { paceSPerKm } from '../../../app/src/core/analysis/analyze';
import { routePoints, type SharedRun } from '../../../app/src/core/sharing/payload';
import { shapeRoute } from '../../../app/src/core/sharing/shape';
import { ElevationChart, PaceChart } from '../../src/components/Charts';
import { RouteLegend, RouteMap, RouteSketch } from '../../src/components/RouteMap';
import { DASH, formatDuration, formatNumber, formatPace } from '../../src/lib/format';

/** Only what the runner shared. */
function Figures({ run }: { run: SharedRun }) {
  const { t, i18n } = useTranslation();
  const metres = (value: number | null) => (value === null ? DASH : formatNumber(value, i18n.language));
  const { distanceM, moving, total, elevation } = run;
  const figures: [key: string, value: string, unit?: string][] = [];
  if (distanceM !== undefined) figures.push(['distance', `${formatNumber(distanceM / 1000, i18n.language, 2)} ${t('units.km')}`]);
  if (moving) figures.push(['movingTime', formatDuration(moving.s)], ['movingPace', formatPace(moving.paceSPerKm), t('units.perKm')]);
  if (total) figures.push(['time', formatDuration(total.s)], ['pace', formatPace(total.paceSPerKm), t('units.perKm')]);
  if (elevation) figures.push(['gain', metres(elevation.gainM), t('units.m')], ['loss', metres(elevation.lossM), t('units.m')]);
  return (
    <dl className={`card figures ${distanceM === undefined ? '' : 'figures--first'}`}>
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

function Splits({ splits }: { splits: NonNullable<SharedRun['splits']> }) {
  const { t, i18n } = useTranslation();
  const hasClimb = splits.some(({ elevationGainM }) => elevationGainM !== undefined);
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
              <th scope="col">{t('splits.time')}</th>
              <th scope="col">{t('splits.pace')}</th>
              {hasClimb && <th scope="col">{t('splits.climb')}</th>}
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
                {hasClimb && <td>{elevationGainM == null ? DASH : `${formatNumber(elevationGainM, i18n.language)} ${t('units.m')}`}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

/** Without a place, so there is no map to load. */
function Shape({ shape }: { shape: NonNullable<SharedRun['shape']> }) {
  const { t } = useTranslation();
  const route = useMemo(() => shapeRoute(shape), [shape]);
  if (!route) return null;
  return (
    <figure className="card">
      <figcaption><h3 className="label">{t('route.title')}</h3></figcaption>
      <RouteSketch route={route} label={t('route.shapeAlt')} />
      <RouteLegend />
    </figure>
  );
}

function Route({ run }: { run: SharedRun }) {
  const { t } = useTranslation();
  const points = useMemo(() => (run.route ? routePoints(run.route) : null), [run]);
  if (points) return <RouteMap points={points} />;
  if (run.shape) return <Shape shape={run.shape} />;
  return (
    <div className="card">
      <h3 className="label">{t('route.title')}</h3>
      <p className="muted">{t('route.none')}</p>
    </div>
  );
}

/** Of the place where the run was, so without the time zone of the visitor. */
function useMoment({ date, time }: SharedRun): string {
  const { i18n } = useTranslation();
  const at = new Date(`${date ?? '2000-01-01'}T${time ?? '00:00'}:00Z`);
  const format = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(i18n.language, { ...options, timeZone: 'UTC' }).format(at);
  return [
    // Some browsers write a comma after the weekday.
    date && format({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).replace(',', ''),
    time && format({ hour: '2-digit', minute: '2-digit' }),
  ].filter(Boolean).join(', ');
}

export function Run({ run }: { run: SharedRun }) {
  const { t } = useTranslation();
  const moment = useMoment(run);
  return (
    <>
      <div>
        <h2 className="title title--page">{run.name ?? t('run.title')}</h2>
        {moment && <p className="moment">{moment}</p>}
      </div>
      <div className="columns">
        <div className="column">
          <Figures run={run} />
          {run.splits && <Splits splits={run.splits} />}
        </div>
        <div className="column">
          <Route run={run} />
          {run.paces && <PaceChart rows={run.paces} />}
          {run.heights && <ElevationChart rows={run.heights} />}
        </div>
      </div>
    </>
  );
}
