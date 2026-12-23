import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { Point } from '../lib/api';
import { projectRoute } from '../lib/route';

export function RouteMap({ points }: { points: Point[] }) {
  const { t } = useTranslation();
  const route = useMemo(() => projectRoute(points), [points]);
  return (
    <figure className="card">
      <figcaption>
        <h3 className="label">{t('route.title')}</h3>
      </figcaption>
      {route ? (
        <>
          <svg className="route" viewBox="0 0 1000 1000" role="img" aria-label={t('route.alt')}>
            {route.lines.map((line, i) => (
              <polyline key={i} points={line} />
            ))}
            <rect className="route__start" x={route.start[0] - 14} y={route.start[1] - 14} width="28" height="28" />
            <circle className="route__finish" cx={route.finish[0]} cy={route.finish[1]} r="24" />
          </svg>
          <p className="legend small">
            <span className="legend__start" aria-hidden="true" /> {t('route.start')}
            <span className="legend__finish" aria-hidden="true" /> {t('route.finish')}
          </p>
        </>
      ) : (
        <p className="muted">{t('route.none')}</p>
      )}
    </figure>
  );
}
