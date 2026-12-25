import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { TrackPoint } from '../core/analysis/analyze';
import { projectRoute } from '../core/analysis/route';
import { Button } from './Button';
import { Card, Muted } from './Page';
import { MapFailed, RouteFrame, useMapProgress } from './RouteFrame';
import { ROUTE_SIZE, RouteLegend, RouteLine } from './RouteLine';
import { Switch } from './Switch';
import { Label } from './Text';
import type { MapChoice } from './useMapChoice';

export function RouteCard({ points, choice }: { points: TrackPoint[]; choice: MapChoice }) {
  const { t } = useTranslation();
  const route = useMemo(() => projectRoute(points, ROUTE_SIZE), [points]);
  const map = useMapProgress(choice.allowed && route !== null);

  function choose(on: boolean): void {
    choice.setAlways(on);
    // A map that is already there stays.
    if (map.status === null || map.status === 'failed') map.retry();
  }

  function show(): void {
    choice.allow();
    map.retry();
  }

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
      <Switch title={t('route.always')} on={choice.always} onChange={choose} />
      {map.status === 'failed' ? <MapFailed onRetry={map.retry} /> : <Muted small>{t('route.privacy')}</Muted>}
      {map.status === null && <Button title={t('route.show')} onPress={show} />}
      {map.status === 'loading' && <Button title={t('route.loading')} disabled />}
    </Card>
  );
}
