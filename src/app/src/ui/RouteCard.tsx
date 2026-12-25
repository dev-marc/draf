import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { TrackPoint } from '../core/analysis/analyze';
import { projectRoute } from '../core/analysis/route';
import { store } from '../platform/recorder';
import { Button } from './Button';
import { Card, Muted } from './Page';
import { ROUTE_SIZE, RouteLegend, RouteLine } from './RouteLine';
import { Switch } from './Switch';
import { Body, Label } from './Text';
import { colors, mapColors, space } from './tokens';

// Loaded only after the runner agreed, so that nothing is requested before.
const RouteMap = lazy(async () => require('./RouteMap') as typeof import('./RouteMap'));

/** Without a connection the map may never answer. */
const MAP_TIMEOUT_MS = 10_000;

function storedChoice(): boolean {
  try {
    return store.alwaysShowsMap();
  } catch {
    return false;
  }
}

export function RouteCard({ points }: { points: TrackPoint[] }) {
  const { t } = useTranslation();
  const route = useMemo(() => projectRoute(points, ROUTE_SIZE), [points]);
  const [always, setAlways] = useState(storedChoice);
  /** Only for this visit to the page. */
  const [asked, setAsked] = useState(false);
  const [status, setStatus] = useState<'loading' | 'shown' | 'failed'>('loading');
  const wantsMap = (always || asked) && route !== null;
  const isLoading = wantsMap && status === 'loading';
  const hasFailed = wantsMap && status === 'failed';

  useEffect(() => {
    if (!isLoading) return;
    const timer = setTimeout(() => setStatus('failed'), MAP_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [isLoading]);

  function choose(on: boolean): void {
    setAlways(on);
    // A map that is already there stays.
    if (!wantsMap || status === 'failed') setStatus('loading');
    try {
      store.setAlwaysShowsMap(on);
    } catch {
      // Storage is full: the choice then lasts for this visit.
    }
  }

  function show(): void {
    setAsked(true);
    setStatus('loading');
  }

  /** Once the map is there, a tile that fails while moving it does not take it away. */
  const settle = (result: 'shown' | 'failed') => setStatus((now) => (now === 'loading' ? result : now));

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
      <View style={styles.frame}>
        {wantsMap && !hasFailed && (
          <View
            style={StyleSheet.absoluteFill}
            // Until then, the line is the image to read.
            importantForAccessibility={status === 'shown' ? 'auto' : 'no-hide-descendants'}
          >
            <Suspense fallback={null}>
              <RouteMap points={points} onShown={() => settle('shown')} onFailed={() => settle('failed')} />
            </Suspense>
          </View>
        )}
        {!(wantsMap && status === 'shown') && (
          // Covers the map until it is complete.
          <View style={styles.cover}>
            <RouteLine route={route} label={t('route.alt')} />
          </View>
        )}
      </View>
      <RouteLegend />
      <Switch title={t('route.always')} on={always} onChange={choose} />
      {hasFailed ? (
        <View style={styles.failed} accessibilityLiveRegion="polite">
          <Body style={styles.failedText}>{t('route.failed')}</Body>
          <Button title={t('route.retry')} onPress={() => setStatus('loading')} />
        </View>
      ) : (
        <Muted small>{t('route.privacy')}</Muted>
      )}
      {!wantsMap && <Button title={t('route.show')} onPress={show} />}
      {isLoading && <Button title={t('route.loading')} disabled />}
    </Card>
  );
}

const styles = StyleSheet.create({
  frame: { aspectRatio: 300 / 236, overflow: 'hidden', backgroundColor: mapColors.bg },
  cover: { ...StyleSheet.absoluteFill, backgroundColor: colors.surface },
  failed: { gap: space[3] },
  failedText: { fontSize: 13, lineHeight: 18 },
});
