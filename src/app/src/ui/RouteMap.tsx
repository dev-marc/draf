// Only loaded after the runner agreed. See RouteCard.
import {
  Camera, LogManager, Map, Marker, TransformRequestManager, type StyleSpecification,
} from '@maplibre/maplibre-react-native';
import { useEffect, useMemo, useRef } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { TrackPoint } from '../core/analysis/analyze';
import { routeBounds, routeLines } from '../core/analysis/route';
import { VERSION } from '../version';
import { FinishMark, StartMark } from './RouteMarks';
import { Body } from './Text';
import { mapColors } from './tokens';

/** Besides this, Draf only contacts its own server for shared runs: see platform/sharing.ts. */
const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const COPYRIGHT_URL = 'https://www.openstreetmap.org/copyright';

const PADDING = { top: 32, right: 32, bottom: 32, left: 32 };
/** OpenStreetMap has no tiles beyond this. */
const MAX_ZOOM = 19;

// OpenStreetMap requires apps to say who they are, and blocks the default name of the HTTP library.
TransformRequestManager.addHeader({ id: 'user-agent', name: 'User-Agent', value: `Draf/${VERSION} (Android)` });
LogManager.setLogLevel('error');

type Props = { points: TrackPoint[]; onShown: () => void; onFailed: () => void };

export default function RouteMap({ points, onShown, onFailed }: Props) {
  const { t } = useTranslation();
  const failed = useRef(onFailed);
  failed.current = onFailed;

  useEffect(() => {
    LogManager.onLog(({ level, message }) => {
      // MapLibre reports a tile that does not load only here.
      if (level === 'error' && message.includes('Failed to load tile')) failed.current();
      // Handled: not also to the JavaScript log. Android's own log on the phone does get it.
      return true;
    });
  }, []);

  const bounds = useMemo(() => routeBounds(points), [points]);
  const mapStyle = useMemo((): StyleSpecification => {
    const line = (id: string, color: string, width: number) => ({
      id, type: 'line' as const, source: 'route',
      layout: { 'line-cap': 'round' as const, 'line-join': 'round' as const },
      paint: { 'line-color': color, 'line-width': width },
    });
    return {
      version: 8,
      sources: {
        osm: { type: 'raster', tiles: [TILE_URL], tileSize: 256, maxzoom: MAX_ZOOM },
        route: {
          type: 'geojson',
          data: { type: 'Feature', properties: {}, geometry: { type: 'MultiLineString', coordinates: routeLines(points) } },
        },
      },
      layers: [
        { id: 'background', type: 'background', paint: { 'background-color': mapColors.bg } },
        { id: 'osm', type: 'raster', source: 'osm' },
        line('route-casing', mapColors.casing, 7),
        line('route', mapColors.line, 3),
      ],
    };
  }, [points]);
  const [start, finish] = [points[0]!, points.at(-1)!];

  return (
    <>
      <View style={StyleSheet.absoluteFill} accessible accessibilityRole="image" accessibilityLabel={t('route.mapAlt')}>
        <Map
          style={StyleSheet.absoluteFill}
          // Scrolls along with the page, and other views can be on top of it.
          androidView="texture"
          mapStyle={mapStyle}
          touchRotate={false}
          touchPitch={false}
          attribution={false}
          logo={false}
          compass={false}
          onDidFinishRenderingMapFully={onShown}
        >
          <Camera initialViewState={{ bounds, padding: PADDING }} maxZoom={MAX_ZOOM} />
          <Marker lngLat={[start.lon, start.lat]} pointerEvents="none">
            <StartMark />
          </Marker>
          <Marker lngLat={[finish.lon, finish.lat]} pointerEvents="none">
            <FinishMark />
          </Marker>
        </Map>
      </View>
      <Pressable
        style={styles.attribution}
        hitSlop={{ top: 30, left: 16 }}
        accessibilityRole="link"
        onPress={() => void Linking.openURL(COPYRIGHT_URL).catch(() => {})}
      >
        <Body style={styles.attributionText}>{t('route.attribution')}</Body>
      </Pressable>
    </>
  );
}

const styles = StyleSheet.create({
  attribution: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    paddingHorizontal: 6,
    backgroundColor: '#FFFFFFE0',
  },
  attributionText: { fontSize: 12, lineHeight: 18, color: mapColors.line },
});
