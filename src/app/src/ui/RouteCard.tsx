import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { TrackPoint } from '../core/analysis/analyze';
import { projectRoute } from '../core/analysis/route';
import { ImageSlides } from './Images';
import { MapOff } from './MapOff';
import { Card, Muted } from './Page';
import { MapFailed, RouteFrame, useMapProgress } from './RouteFrame';
import { ROUTE_SIZE, RouteLegend, RouteLine } from './RouteLine';
import { Label } from './Text';

type Props = { points: TrackPoint[]; images: string[]; showsMap: boolean; onShowOnce: () => void; onMapSettings: () => void };

/** The map, and the images to which the runner can swipe. */
export function RouteCard({ points, images, showsMap, onShowOnce, onMapSettings }: Props) {
  const { t } = useTranslation();
  const route = useMemo(() => projectRoute(points, ROUTE_SIZE), [points]);
  const map = useMapProgress(showsMap && route !== null);
  const [page, setPage] = useState(0);
  const hasImages = images.length > 0;
  // Images can be gone after editing. Kept, because the list does not go back by itself when others are added later.
  if (page > images.length) setPage(images.length);

  const first = route ? (
    <RouteFrame map={map} points={points} mapLabel={t('route.mapAlt')} canDrag={!hasImages}>
      <RouteLine route={route} label={t('route.alt')} />
    </RouteFrame>
  ) : <Muted>{t('route.none')}</Muted>;
  return (
    <Card>
      <Label accessibilityRole="header">{page === 0 ? t('route.title') : t('images.one', { n: page, count: images.length })}</Label>
      {hasImages
        ? <ImageSlides images={images} first={route ? first : <View style={styles.none}>{first}</View>} page={page} onPage={setPage} />
        : first}
      {route && page === 0 && (
        <>
          <RouteLegend />
          {!showsMap && (
            <>
              <MapOff onShowOnce={onShowOnce} onSettings={onMapSettings} />
              <Muted small>{t('route.privacy')}</Muted>
            </>
          )}
          {map.status === 'loading' && <Muted small>{t('route.loading')}</Muted>}
          {map.status === 'failed' && <MapFailed onRetry={map.retry} />}
        </>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  none: { flex: 1, justifyContent: 'center' },
});
