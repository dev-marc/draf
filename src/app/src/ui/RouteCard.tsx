import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { TrackPoint } from '../core/analysis/analyze';
import { projectRoute } from '../core/analysis/route';
import { MapOff } from './MapOff';
import { Card, Muted } from './Page';
import { MapFailed, RouteFrame, useMapProgress } from './RouteFrame';
import { ROUTE_SIZE, RouteLegend, RouteLine } from './RouteLine';
import { Label } from './Text';

type Props = { points: TrackPoint[]; showsMap: boolean; onShowOnce: () => void; onMapSettings: () => void };

export function RouteCard({ points, showsMap, onShowOnce, onMapSettings }: Props) {
  const { t } = useTranslation();
  const route = useMemo(() => projectRoute(points, ROUTE_SIZE), [points]);
  const map = useMapProgress(showsMap && route !== null);

  if (!route) {
    return (
      <Card>
        <Label accessibilityRole="header">{t('route.title')}</Label>
        <Muted>{t('route.none')}</Muted>
      </Card>
    );
  }
  return (
    <Card>
      <Label accessibilityRole="header">{t('route.title')}</Label>
      <RouteFrame map={map} points={points} visible={points} mapLabel={t('route.mapAlt')}>
        <RouteLine route={route} label={t('route.alt')} />
      </RouteFrame>
      <RouteLegend />
      {!showsMap && (
        <>
          <MapOff onShowOnce={onShowOnce} onSettings={onMapSettings} />
          <Muted small>{t('route.privacy')}</Muted>
        </>
      )}
      {map.status === 'loading' && <Muted small>{t('route.loading')}</Muted>}
      {map.status === 'failed' && <MapFailed onRetry={map.retry} />}
    </Card>
  );
}
