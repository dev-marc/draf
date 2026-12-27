import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TrackPoint } from '../core/analysis/analyze';
import { projectRoute } from '../core/analysis/route';
import { mapSetting } from './mapSetting';
import { Card, Muted } from './Page';
import { MapFailed, RouteFrame, useMapProgress } from './RouteFrame';
import { ROUTE_SIZE, RouteLegend, RouteLine } from './RouteLine';
import { Switch } from './Switch';
import { Label } from './Text';

export function RouteCard({ points }: { points: TrackPoint[] }) {
  const { t } = useTranslation();
  const route = useMemo(() => projectRoute(points, ROUTE_SIZE), [points]);
  /** Starts at the setting, and does not change it. */
  const [showsMap, setShowsMap] = useState(mapSetting);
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
      <Switch title={t('route.show')} on={showsMap} onChange={setShowsMap} />
      {map.status === 'loading' && <Muted small>{t('route.loading')}</Muted>}
      {map.status === 'failed' ? <MapFailed onRetry={map.retry} /> : <Muted small>{t('route.privacy')}</Muted>}
    </Card>
  );
}
