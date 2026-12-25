import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Polyline, Rect } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import type { TrackPoint } from '../core/analysis/analyze';
import { projectRoute, type Route } from '../core/analysis/route';
import { store } from '../platform/recorder';
import { Button } from './Button';
import { Card, Muted } from './Page';
import { FinishMark, StartMark } from './RouteMarks';
import { Body, Label } from './Text';
import { colors, mapColors, space } from './tokens';

// Loaded only after the runner agreed, so that nothing is requested before.
const RouteMap = lazy(async () => require('./RouteMap') as typeof import('./RouteMap'));

/** Without a connection the map may never answer. */
const MAP_TIMEOUT_MS = 10_000;

/** Units of the drawing. It is about 236 dp high, so 1 dp is about 4 units. */
const SIZE = 1000;
const DP = 4;

function RouteLine({ route, label }: { route: Route; label: string }) {
  const [x, y] = route.start;
  const mark = { stroke: colors.bg, strokeWidth: 2 * DP };
  return (
    <Svg style={styles.fill} viewBox={`0 0 ${SIZE} ${SIZE}`} accessible accessibilityRole="image" accessibilityLabel={label}>
      {route.lines.map((line, i) => (
        <Polyline key={i} points={line} fill="none" stroke={colors.ink} strokeWidth={3 * DP} strokeLinejoin="round" strokeLinecap="round" />
      ))}
      <Rect x={x - 6 * DP} y={y - 6 * DP} width={12 * DP} height={12 * DP} fill={colors.lime} {...mark} />
      <Circle cx={route.finish[0]} cy={route.finish[1]} r={6 * DP} fill={colors.ink} {...mark} />
    </Svg>
  );
}

/** Looks small, but is as easy to press as a button. */
function Switch({ title, on, onChange }: { title: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={title}
      accessibilityState={{ checked: on }}
      onPress={() => onChange(!on)}
      style={styles.switch}
    >
      <Body style={styles.switchLabel}>{title}</Body>
      <View style={[styles.track, on && styles.trackOn]}>
        <View style={[styles.thumb, on && styles.thumbOn]} />
      </View>
    </Pressable>
  );
}

function storedChoice(): boolean {
  try {
    return store.alwaysShowsMap();
  } catch {
    return false;
  }
}

export function RouteCard({ points }: { points: TrackPoint[] }) {
  const { t } = useTranslation();
  const route = useMemo(() => projectRoute(points, SIZE), [points]);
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
      <View style={styles.legend} accessible accessibilityLabel={`${t('route.start')}, ${t('route.finish')}`}>
        <StartMark />
        <Muted small>{t('route.start')}</Muted>
        <View style={styles.legendGap} />
        <FinishMark />
        <Muted small>{t('route.finish')}</Muted>
      </View>
      <Switch title={t('route.always')} on={always} onChange={choose} />
      {hasFailed ? (
        <View style={styles.failed} accessibilityLiveRegion="polite">
          <Body style={styles.switchLabel}>{t('route.failed')}</Body>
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
  fill: { flex: 1 },
  frame: { aspectRatio: 300 / 236, overflow: 'hidden', backgroundColor: mapColors.bg },
  cover: { ...StyleSheet.absoluteFill, backgroundColor: colors.surface },
  legend: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  legendGap: { width: space[1] },
  switch: {
    minHeight: 48,
    marginVertical: -space[2],
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[4],
  },
  switchLabel: { flexShrink: 1, fontSize: 13, lineHeight: 18 },
  track: { width: 36, height: 20, padding: 2, borderWidth: 2, borderColor: colors.lineStrong, borderRadius: 10 },
  trackOn: { backgroundColor: colors.lime, borderColor: colors.lime },
  thumb: { width: 12, height: 12, borderRadius: 6, backgroundColor: colors.inkMuted },
  thumbOn: { backgroundColor: colors.onLime, marginLeft: 16 },
  failed: { gap: space[3] },
});
