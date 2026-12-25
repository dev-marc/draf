// Only loaded after the runner agreed. See RouteFrame.
import {
  Camera, GeoJSONSource, Layer, LogManager, Map, Marker, TransformRequestManager, type StyleSpecification,
} from '@maplibre/maplibre-react-native';
import { useEffect, useMemo, useRef } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { routeBounds, routeLines, type RoutePoint } from '../core/analysis/route';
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

const MAP_STYLE: StyleSpecification = {
  version: 8,
  sources: { osm: { type: 'raster', tiles: [TILE_URL], tileSize: 256, maxzoom: MAX_ZOOM } },
  layers: [
    { id: 'background', type: 'background', paint: { 'background-color': mapColors.bg } },
    { id: 'osm', type: 'raster', source: 'osm' },
  ],
};
const ROUND = { 'line-cap': 'round', 'line-join': 'round' } as const;
const NOTHING: RoutePoint[][] = [];

/** The map fits `points`. `hidden` parts are dashed, and the marks are at the ends of `visible`. */
type Props = {
  points: RoutePoint[];
  visible: RoutePoint[];
  hidden?: RoutePoint[][];
  label: string;
  onShown: () => void;
  onFailed: () => void;
};

export default function RouteMap({ points, visible, hidden = NOTHING, label, onShown, onFailed }: Props) {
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
  // Separate from the style, so that the map itself stays when the visible part changes.
  const route = useMemo((): GeoJSON.FeatureCollection => {
    const part = (points: RoutePoint[], isHidden: boolean): GeoJSON.Feature => ({
      type: 'Feature', properties: { isHidden }, geometry: { type: 'MultiLineString', coordinates: routeLines(points) },
    });
    const cut = hidden.filter((points) => routeLines(points).length > 0);
    return { type: 'FeatureCollection', features: [...cut.map((points) => part(points, true)), part(visible, false)] };
  }, [visible, hidden]);
  const [start, finish] = [visible[0]!, visible.at(-1)!];

  return (
    <>
      <View style={StyleSheet.absoluteFill} accessible accessibilityRole="image" accessibilityLabel={label}>
        <Map
          style={StyleSheet.absoluteFill}
          // Scrolls along with the page, and other views can be on top of it.
          androidView="texture"
          mapStyle={MAP_STYLE}
          touchRotate={false}
          touchPitch={false}
          attribution={false}
          logo={false}
          compass={false}
          onDidFinishRenderingMapFully={onShown}
        >
          <Camera initialViewState={{ bounds, padding: PADDING }} maxZoom={MAX_ZOOM} />
          <GeoJSONSource id="route" data={route}>
            <Layer
              id="route-hidden" type="line" filter={['==', ['get', 'isHidden'], true]} layout={ROUND}
              paint={{ 'line-color': mapColors.line, 'line-width': 3, 'line-dasharray': [0.7, 1.7] }}
            />
            <Layer
              id="route-casing" type="line" filter={['==', ['get', 'isHidden'], false]} layout={ROUND}
              paint={{ 'line-color': mapColors.casing, 'line-width': 7 }}
            />
            <Layer
              id="route-line" type="line" filter={['==', ['get', 'isHidden'], false]} layout={ROUND}
              paint={{ 'line-color': mapColors.line, 'line-width': 3 }}
            />
          </GeoJSONSource>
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
