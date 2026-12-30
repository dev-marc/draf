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

type Props = {
  points: RoutePoint[];
  gone?: RoutePoint[] | undefined;
  area: RoutePoint[];
  label: string;
  canDrag: boolean;
  onShown: () => void;
  onFailed: () => void;
};

const lineOf = (points: RoutePoint[]): GeoJSON.Feature => ({
  type: 'Feature', properties: {}, geometry: { type: 'MultiLineString', coordinates: routeLines(points) },
});

export default function RouteMap({ points, gone, area, label, canDrag, onShown, onFailed }: Props) {
  const failed = useRef(onFailed);
  failed.current = onFailed;

  useEffect(() => {
    onTileFailed(() => failed.current());
  }, []);

  const bounds = useMemo(() => routeBounds(area), [area]);
  const route = useMemo(() => lineOf(points), [points]);
  const deleted = useMemo(() => gone && lineOf(gone), [gone]);
  const [start, finish] = [points[0]!, points.at(-1)!];

  return (
    <>
      <View style={StyleSheet.absoluteFill} accessible accessibilityRole="image" accessibilityLabel={label}>
        <Map
          style={StyleSheet.absoluteFill}
          // Scrolls along with the page, and other views can be on top of it.
          androidView="texture"
          mapStyle={MAP_STYLE}
          // The library keeps every touch to itself as long as this is on.
          dragPan={canDrag}
          touchRotate={false}
          touchPitch={false}
          attribution={false}
          logo={false}
          compass={false}
          onDidFinishRenderingMapFully={onShown}
        >
          <Camera initialViewState={{ bounds, padding: PADDING }} maxZoom={MAX_ZOOM} />
          {deleted && (
            <GeoJSONSource id="gone" data={deleted}>
              <Layer id="gone-casing" type="line" layout={ROUND} paint={{ 'line-color': mapColors.goneCasing, 'line-width': 7 }} />
              <Layer id="gone-line" type="line" layout={ROUND} paint={{ 'line-color': mapColors.gone, 'line-width': 3.5, 'line-dasharray': [0.1, 2] }} />
            </GeoJSONSource>
          )}
          <GeoJSONSource id="route" data={route}>
            <Layer
              id="route-casing" type="line" layout={ROUND}
              paint={{ 'line-color': mapColors.casing, 'line-width': 7 }}
            />
            <Layer
              id="route-line" type="line" layout={ROUND}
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
