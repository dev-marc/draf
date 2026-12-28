import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { ACTIVITY_ICONS } from '../../../app/src/core/activityIcons';
import { FIRST_TYPE, rulesOf, speedOf, type Rules } from '../../../app/src/core/activityType';
import { paceSPerKm } from '../../../app/src/core/analysis/analyze';
import { routePoints, type SharedRun } from '../../../app/src/core/sharing/payload';
import { shapeRoute } from '../../../app/src/core/sharing/shape';
import { ElevationChart, PaceChart, SpeedChart } from '../../src/components/Charts';
import { RouteLegend, RouteMap, RouteSketch } from '../../src/components/RouteMap';
import { DASH, formatDuration, formatNumber, formatPace } from '../../src/lib/format';

/** A link from before Draf 1.3 has no type. It was always a run. */
const rulesFor = ({ type = FIRST_TYPE }: SharedRun): Rules => rulesOf(type);

function useRate({ usesSpeed, paceM }: Rules): (pace: number | null) => string {
  const { i18n } = useTranslation();
  return (pace) => {
    if (!usesSpeed) return formatPace(pace === null ? null : (pace * paceM) / 1000);
    const speed = speedOf(pace);
    return speed === null ? DASH : formatNumber(speed, i18n.language, 1);
  };
}

/** Only what the sender shared. */
function Figures({ run }: { run: SharedRun }) {
  const { t, i18n } = useTranslation();
  const metres = (value: number | null) => (value === null ? DASH : formatNumber(value, i18n.language));
  const rules = rulesFor(run);
  const { usesSpeed: isSpeed, paceM } = rules;
  const rate = useRate(rules);
  const unit = t(isSpeed ? 'units.perHour' : paceM === 100 ? 'units.per100' : 'units.perKm');
  const { distanceM, moving, total, elevation } = run;
  const figures: [key: string, value: string, unit?: string][] = [];
  if (distanceM !== undefined) figures.push(['distance', `${formatNumber(distanceM / 1000, i18n.language, 2)} ${t('units.km')}`]);
  if (moving) figures.push(['movingTime', formatDuration(moving.s)], [isSpeed ? 'movingSpeed' : 'movingPace', rate(moving.paceSPerKm), unit]);
  if (total) figures.push(['time', formatDuration(total.s)], [isSpeed ? 'speed' : 'pace', rate(total.paceSPerKm), unit]);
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

function Splits({ splits, rules }: { splits: NonNullable<SharedRun['splits']>; rules: Rules }) {
  const { t, i18n } = useTranslation();
  const rate = useRate(rules);
  const { usesSpeed, paceM, splitM } = rules;
  const inKm = splitM === 1000;
  /** The last split can be shorter than the others; it then shows its distance. */
  const placeOf = (index: number, distanceM: number): string => {
    if (Math.round(distanceM) >= splitM) return inKm ? String(index) : formatNumber(index * splitM, i18n.language);
    return inKm ? formatNumber(distanceM / 1000, i18n.language, 2) : `${formatNumber(distanceM, i18n.language)} ${t('units.m')}`;
  };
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
              <th scope="col">{t(inKm ? 'splits.km' : 'splits.m')}</th>
              <th scope="col">{t('splits.time')}</th>
              <th scope="col">{t(usesSpeed ? 'splits.speed' : paceM === 100 ? 'splits.pace100' : 'splits.pace')}</th>
              {hasClimb && <th scope="col">{t('splits.climb')}</th>}
            </tr>
          </thead>
          <tbody>
            {splits.map(({ index, distanceM, durationS, elevationGainM }) => (
              <tr key={index}>
                <th scope="row">{placeOf(index, distanceM)}</th>
                <td>{formatDuration(durationS)}</td>
                <td>{rate(paceSPerKm(durationS, distanceM))}</td>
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
  const rules = rulesFor(run);
  const about = [run.type && t(`type.${run.type}`), moment].filter(Boolean).join(' · ');
  return (
    <>
      <div>
        <div className="heading">
          {/* The name of the type is below it. */}
          {run.type && <svg className="type" viewBox="0 0 24 24" aria-hidden="true"><path d={ACTIVITY_ICONS[run.type]} /></svg>}
          <h2 className="title title--page">{run.name ?? t('run.title')}</h2>
        </div>
        {about && <p className="moment">{about}</p>}
        {run.description !== undefined && <p className="description">{run.description}</p>}
      </div>
      <div className="columns">
        <div className="column">
          <Figures run={run} />
          {run.splits && <Splits splits={run.splits} rules={rules} />}
        </div>
        <div className="column">
          <Route run={run} />
          {run.paces && (rules.usesSpeed ? <SpeedChart rows={run.paces} /> : <PaceChart rows={run.paces} paceM={rules.paceM} />)}
          {run.heights && <ElevationChart rows={run.heights} />}
        </div>
      </div>
    </>
  );
}
