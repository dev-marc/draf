import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { RoutePoint } from '../core/analysis/route';
import { Button } from './Button';
import { Body } from './Text';
import { mapColors, space } from './tokens';

// Loaded only after the runner turned the map on, so that nothing is requested before.
const RouteMap = lazy(async () => require('./RouteMap') as typeof import('./RouteMap'));

/** Without a connection the map may never answer. */
const MAP_TIMEOUT_MS = 10_000;

type Status = 'loading' | 'shown' | 'failed';
export type MapProgress = {
  /** Null without a map. */
  status: Status | null;
  settle: (result: 'shown' | 'failed') => void;
  retry: () => void;
};

export function useMapProgress(wantsMap: boolean): MapProgress {
  const [status, setStatus] = useState<Status>('loading');
  const isLoading = wantsMap && status === 'loading';
  useEffect(() => {
    if (!isLoading) return;
    const timer = setTimeout(() => setStatus('failed'), MAP_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [isLoading]);
  useEffect(() => {
    // The map is gone, so the next one has to load again.
    if (!wantsMap) setStatus('loading');
  }, [wantsMap]);
  return {
    status: wantsMap ? status : null,
    /** Once the map is there, a tile that fails while moving it does not take it away. */
    settle: (result) => setStatus((now) => (now === 'loading' ? result : now)),
    retry: () => setStatus('loading'),
  };
}

type Props = {
  map: MapProgress;
  points: RoutePoint[];
  /** What will be deleted. */
  gone?: RoutePoint[];
  /** What the map shows at first, when that is more than `points`. */
  area?: RoutePoint[];
  mapLabel: string;
  /** One finger moves the map. Off where it swipes to an image. */
  canDrag?: boolean;
  /** The line, for as long as there is no map. */
  children: ReactNode;
};

export function RouteFrame({ map, points, gone, area = points, mapLabel, canDrag = true, children }: Props) {
  const isShown = map.status === 'shown';
  return (
    <View style={styles.frame}>
      {(isShown || map.status === 'loading') && (
        <View
          style={StyleSheet.absoluteFill}
          // Until then, the line is the image to read.
          importantForAccessibility={isShown ? 'auto' : 'no-hide-descendants'}
        >
          <Suspense fallback={null}>
            <RouteMap
              points={points} gone={gone} area={area} label={mapLabel} canDrag={canDrag}
              onShown={() => map.settle('shown')} onFailed={() => map.settle('failed')}
            />
          </Suspense>
        </View>
      )}
      {/* Covers the map until it is complete. */}
      {!isShown && <View style={styles.cover}>{children}</View>}
    </View>
  );
}

export function MapFailed({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <View style={styles.failed} accessibilityLiveRegion="polite">
      <Body style={styles.failedText}>{t('route.failed')}</Body>
      <Button title={t('route.retry')} onPress={onRetry} />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { aspectRatio: 300 / 236, overflow: 'hidden', backgroundColor: mapColors.bg },
  cover: { ...StyleSheet.absoluteFill, backgroundColor: mapColors.plain },
  failed: { gap: space[3] },
  failedText: { fontSize: 13, lineHeight: 18 },
});
