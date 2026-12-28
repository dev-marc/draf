// Only loaded while the map of a recording is on. See RecordingMap.
import { Camera, GeoJSONSource, Layer, Map, Marker, type CameraRef } from '@maplibre/maplibre-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import Svg, { Circle, Path } from 'react-native-svg';
import type { Place } from '../core/analysis/geo';
import type { Live } from '../core/live';
import { MAP_STYLE, MAX_ZOOM, onTileFailed } from '../platform/mapTiles';
import { MapAttribution } from './MapAttribution';
import { StartMark } from './RouteMarks';
import { Body } from './Text';
import { colors, mapColors, space } from './tokens';

/** Shows a few streets around the runner. */
const FIRST_ZOOM = 16;
/** Without a connection the map may never answer. */
const MAP_TIMEOUT_MS = 10_000;
/** After this long without a failure, the connection is back. */
const FAILURE_LASTS_MS = 30_000;
const ARROW = 40;

const ROUND = { 'line-cap': 'round', 'line-join': 'round' } as const;
const CASING = { 'line-color': mapColors.casing, 'line-width': 7 };
const LINE = { 'line-color': mapColors.line, 'line-width': 3 };

const toLines = (track: Place[][]): GeoJSON.FeatureCollection => ({
  type: 'FeatureCollection',
  features: [{
    type: 'Feature', properties: {},
    geometry: { type: 'MultiLineString', coordinates: track.filter((part) => part.length > 1).map((part) => part.map(({ lon, lat }) => [lon, lat])) },
  }],
});

/** Whether a part of the map is missing. Counts only time in which Draf is visible: Android draws nothing otherwise. */
function useMapFailure() {
  const [failed, setFailed] = useState(false);
  /** Since when the map is not complete. Null when it is. */
  const waitingSince = useRef<number | null>(Date.now());
  const tileFailedAt = useRef<number | null>(null);
  useEffect(() => {
    onTileFailed(() => {
      tileFailedAt.current = Date.now();
      setFailed(true);
    });
    const timer = setInterval(() => {
      const now = Date.now();
      if (AppState.currentState === 'background') {
        if (waitingSince.current !== null) waitingSince.current = now;
        return;
      }
      const isLate = waitingSince.current !== null && now - waitingSince.current >= MAP_TIMEOUT_MS;
      const hasFailed = tileFailedAt.current !== null && now - tileFailedAt.current < FAILURE_LASTS_MS;
      setFailed(isLate || hasFailed);
    }, 1000);
    return () => clearInterval(timer);
  }, []);
  return {
    failed,
    onPartly: () => { waitingSince.current ??= Date.now(); },
    onComplete: () => { waitingSince.current = null; },
  };
}

/** Points north. The view around it turns it. */
function Position({ heading }: { heading: number | null }) {
  const edge = { fill: colors.lime, stroke: colors.bg, strokeWidth: 3, strokeLinejoin: 'round' } as const;
  return (
    <View style={[styles.arrow, heading !== null && { transform: [{ rotate: `${Math.round(heading)}deg` }] }]}>
      <Svg width={ARROW} height={ARROW} viewBox="-20 -22 40 44">
        {heading === null ? <Circle r={10} {...edge} /> : <Path d="M0-18L14 15L0 8L-14 15Z" {...edge} />}
      </Svg>
    </View>
  );
}

export default function LiveMap({ live, position }: { live: Live; position: Place }) {
  const { t } = useTranslation();
  const camera = useRef<CameraRef>(null);
  const [follows, setFollows] = useState(true);
  const { failed, onPartly, onComplete } = useMapFailure();
  const { lat, lon } = position;
  const [first] = useState<[number, number]>([lon, lat]);

  useEffect(() => {
    // Without an animation: that would draw all the time, which costs battery. The zoom stays as it is.
    if (follows) camera.current?.jumpTo({ center: [lon, lat] });
  }, [follows, lat, lon]);

  const { track } = live;
  // Only the last part still changes.
  const done = useMemo(() => toLines(track.slice(0, -1)), [track.length]);
  const last = useMemo(() => toLines(track.slice(-1)), [track]);
  const start = track[0]?.[0];

  return (
    <>
      <View style={StyleSheet.absoluteFill} accessible accessibilityRole="image" accessibilityLabel={t('route.mapAlt')}>
        <Map
          style={StyleSheet.absoluteFill}
          // Other views are on top of it.
          androidView="texture"
          mapStyle={MAP_STYLE}
          touchRotate={false}
          touchPitch={false}
          attribution={false}
          logo={false}
          compass={false}
          onRegionWillChange={({ nativeEvent }) => { if (nativeEvent.userInteraction) setFollows(false); }}
          onDidFinishRenderingFrame={onPartly}
          onDidFinishRenderingFrameFully={onComplete}
        >
          <Camera ref={camera} initialViewState={{ center: first, zoom: FIRST_ZOOM }} maxZoom={MAX_ZOOM} />
          <GeoJSONSource id="track" data={done}>
            <Layer id="track-casing" type="line" layout={ROUND} paint={CASING} />
          </GeoJSONSource>
          <GeoJSONSource id="track-last" data={last}>
            <Layer id="track-last-casing" type="line" layout={ROUND} paint={CASING} />
          </GeoJSONSource>
          {/* Above both edges, so that nothing shows where the parts meet. */}
          <Layer id="track-line" source="track" type="line" layout={ROUND} paint={LINE} />
          <Layer id="track-last-line" source="track-last" type="line" layout={ROUND} paint={LINE} />
          {start && (
            <Marker id="start" lngLat={[start.lon, start.lat]} pointerEvents="none">
              <StartMark />
            </Marker>
          )}
          <Marker id="position" lngLat={[lon, lat]} pointerEvents="none">
            <Position heading={live.heading} />
          </Marker>
        </Map>
      </View>
      {failed && (
        <View style={styles.failed} accessibilityLiveRegion="polite" pointerEvents="none">
          <Body style={styles.failedText}>{t('record.mapFailed')}</Body>
        </View>
      )}
      {!follows && (
        <Pressable style={styles.follow} accessibilityRole="button" onPress={() => setFollows(true)}>
          <Body style={styles.followText}>{t('record.follow')}</Body>
        </Pressable>
      )}
      <MapAttribution />
    </>
  );
}

const styles = StyleSheet.create({
  arrow: { width: ARROW, height: ARROW },
  failed: {
    position: 'absolute', top: space[3], left: space[3], right: space[3], paddingHorizontal: space[3], paddingVertical: space[2],
    backgroundColor: colors.bg,
  },
  failedText: { fontSize: 13, lineHeight: 18 },
  follow: {
    position: 'absolute', left: space[3], bottom: 28, minHeight: 48, justifyContent: 'center', paddingHorizontal: space[4],
    borderWidth: 2, borderColor: colors.lime, backgroundColor: colors.bg,
  },
  followText: { fontWeight: '800', fontSize: 13, lineHeight: 18 },
});
