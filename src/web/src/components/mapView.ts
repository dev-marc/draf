// MapLibre and its CSS live in this module only, so RouteMap can load them on demand.
import { AttributionControl, LngLatBounds, Map, Marker, NavigationControl, setWorkerUrl } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import type { TrackPoint } from '../../../app/src/core/analysis/analyze';

setWorkerUrl(workerUrl);

export const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

export interface MapOptions {
  attribution: string;
  /** MapLibre UI strings, keyed by its locale ids. */
  locale: Record<string, string>;
  start: string;
  finish: string;
  onTileError: () => void;
}

/** Draws the route on OSM raster tiles. Returns a cleanup function; throws without WebGL. */
export function createMap(container: HTMLElement, points: TrackPoint[], options: MapOptions): () => void {
  const css = getComputedStyle(container);
  const color = (name: string) => css.getPropertyValue(name).trim();
  const lngLat = (p: TrackPoint): [number, number] => [p.lon, p.lat];

  // One line per segment, so pauses and gaps are never bridged.
  const segments: Record<number, [number, number][]> = {};
  const bounds = new LngLatBounds();
  for (const p of points) {
    (segments[p.segment] ??= []).push(lngLat(p));
    bounds.extend(lngLat(p));
  }

  const map = new Map({
    container,
    locale: options.locale,
    // Start at the route, so no tiles are requested for areas that are never shown.
    bounds,
    fitBoundsOptions: { padding: 32, maxZoom: 17 },
    cooperativeGestures: true,
    dragRotate: false,
    pitchWithRotate: false,
    touchPitch: false,
    attributionControl: false,
    style: {
      version: 8,
      sources: {
        osm: { type: 'raster', tiles: [TILE_URL], tileSize: 256, maxzoom: 19, attribution: options.attribution },
        route: {
          type: 'geojson',
          data: {
            type: 'Feature',
            properties: {},
            geometry: { type: 'MultiLineString', coordinates: Object.values(segments).filter((s) => s.length > 1) },
          },
        },
      },
      layers: [
        { id: 'background', type: 'background', paint: { 'background-color': color('--map-bg') } },
        { id: 'osm', type: 'raster', source: 'osm' },
        {
          id: 'route-casing', type: 'line', source: 'route',
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: { 'line-color': color('--map-casing'), 'line-width': 7 },
        },
        {
          id: 'route', type: 'line', source: 'route',
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: { 'line-color': color('--map-line'), 'line-width': 3 },
        },
      ],
    },
  });
  map.touchZoomRotate.disableRotation();
  map.keyboard.disableRotation();
  map.addControl(new AttributionControl({ compact: false }));
  map.addControl(new NavigationControl({ showCompass: false }), 'top-right');
  map.on('error', (event) => {
    if ((event as { sourceId?: string }).sourceId === 'osm') options.onTileError();
  });

  const marker = (className: string, label: string, at: TrackPoint) => {
    const element = document.createElement('div');
    element.className = className;
    element.title = label;
    new Marker({ element }).setLngLat(lngLat(at)).addTo(map);
    element.setAttribute('aria-label', label);
    element.setAttribute('role', 'img');
  };
  marker('map-marker map-marker--start', options.start, points[0]!);
  marker('map-marker map-marker--finish', options.finish, points[points.length - 1]!);

  return () => map.remove();
}
