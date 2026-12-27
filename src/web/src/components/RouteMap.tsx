import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { projectRoute, type Route, type RoutePoint } from '../../../app/src/core/analysis/route';

/** Plain line drawing: for a route without a map, or when the map cannot start (no WebGL, or the library did not load). */
export function RouteSketch({ route, label }: { route: Route; label: string }) {
  return (
    <svg className="route" viewBox="0 0 1000 1000" role="img" aria-label={label}>
      {route.lines.map((line, i) => (
        <polyline key={i} points={line} />
      ))}
      <rect className="route__start" x={route.start[0] - 14} y={route.start[1] - 14} width="28" height="28" />
      <circle className="route__finish" cx={route.finish[0]} cy={route.finish[1]} r="24" />
    </svg>
  );
}

export function RouteLegend() {
  const { t } = useTranslation();
  return (
    <p className="legend small">
      <span className="legend__start" aria-hidden="true" /> {t('route.start')}
      <span className="legend__finish" aria-hidden="true" /> {t('route.finish')}
    </p>
  );
}

export function RouteMap({ points }: { points: RoutePoint[] }) {
  const { t } = useTranslation();
  const route = useMemo(() => projectRoute(points), [points]);
  const container = useRef<HTMLDivElement>(null);
  const [mapFailed, setMapFailed] = useState(false);
  const [tilesFailed, setTilesFailed] = useState(false);
  const drawable = route !== null;

  useEffect(() => {
    if (!drawable) return;
    let cancelled = false;
    let remove: (() => void) | undefined;
    setMapFailed(false);
    setTilesFailed(false);
    import('./mapView')
      .then(({ createMap }) => {
        if (cancelled || !container.current) return;
        remove = createMap(container.current, points, {
          attribution: `<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© ${t('route.attribution')}</a>`,
          locale: {
            'Map.Title': t('route.alt'),
            'NavigationControl.ZoomIn': t('route.zoomIn'),
            'NavigationControl.ZoomOut': t('route.zoomOut'),
            'CooperativeGesturesHandler.WindowsHelpText': t('route.gestureCtrl'),
            'CooperativeGesturesHandler.MacHelpText': t('route.gestureCmd'),
            'CooperativeGesturesHandler.MobileHelpText': t('route.gestureTouch'),
          },
          start: t('route.start'),
          finish: t('route.finish'),
          onTileError: () => setTilesFailed(true),
        });
      })
      .catch(() => {
        if (!cancelled) setMapFailed(true);
      });
    return () => {
      cancelled = true;
      remove?.();
    };
  }, [points, drawable, t]);

  return (
    <figure className="card">
      <figcaption>
        <h3 className="label">{t('route.title')}</h3>
      </figcaption>
      {route ? (
        <>
          {mapFailed ? (
            <>
              <p className="muted small" role="status">{t('route.mapFailed')}</p>
              <RouteSketch route={route} label={t('route.alt')} />
            </>
          ) : (
            <div ref={container} className="map" />
          )}
          {tilesFailed && !mapFailed && <p className="small" role="status">{t('route.tilesFailed')}</p>}
          <RouteLegend />
          {!mapFailed && <p className="muted small">{t('route.privacy')}</p>}
        </>
      ) : (
        <p className="muted">{t('route.none')}</p>
      )}
    </figure>
  );
}
