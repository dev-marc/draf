const EARTH_RADIUS_M = 6_371_008.8;

export type Place = { lat: number; lon: number };

const rad = (degrees: number): number => (degrees * Math.PI) / 180;

export function haversineM(a: Place, b: Place): number {
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}
