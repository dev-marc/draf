// Only loaded after the runner agreed. See RouteFrame.
import { Camera, GeoJSONSource, Layer, Map, Marker } from '@maplibre/maplibre-react-native';
import { useEffect, useMemo, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { routeBounds, routeLines, type RoutePoint } from '../core/analysis/route';
import { MAP_STYLE, MAX_ZOOM, onTileFailed } from '../platform/mapTiles';
import { MapAttribution } from './MapAttribution';
import { FinishMark, StartMark } from './RouteMarks';
import { mapColors } from './tokens';

const PADDING = { top: 32, right: 32, bottom: 32, left: 32 };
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
  const failed = useRef(onFailed);
  failed.current = onFailed;

  useEffect(() => {
    onTileFailed(() => failed.current());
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
      <MapAttribution />
    </>
  );
}
