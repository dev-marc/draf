import { projectRoute, type Route, type RoutePoint } from '../analysis/route';

type Place = readonly [number, number];

const between = (a: Place, b: Place): number => Math.hypot(b[0] - a[0], b[1] - a[1]);

/**
 * The same line with points at equal distances, and the last point. GPS gives a point each second, so the number of points
 * would tell how long the run took, and the space between them how fast it was.
 */
export function evenly(line: readonly Place[], step: number): [number, number][] {
  const [first] = line;
  if (!first) return [];
  const result: [number, number][] = [[...first]];
  let left = step;
  for (let i = 1; i < line.length; i++) {
    const [from, to] = [line[i - 1]!, line[i]!];
    const length = between(from, to);
    let done = 0;
    while (length - done >= left) {
      done += left;
      const part = done / length;
      result.push([from[0] + (to[0] - from[0]) * part, from[1] + (to[1] - from[1]) * part]);
      left = step;
    }
    left -= length - done;
  }
  const last = line.at(-1)!;
  if (between(result.at(-1)!, last) > step / 100) result.push([...last]);
  return result;
}

const M_PER_DEGREE = 111_195;

/** The route with a point every `metres`. The ends of each segment stay. */
export function evenRoute(points: RoutePoint[], metres: number): RoutePoint[] {
  const k = Math.cos(((points[0]?.lat ?? 0) * Math.PI) / 180);
  const lines = new Map<number, Place[]>();
  for (const { lat, lon, segment } of points) {
    const line = lines.get(segment) ?? [];
    line.push([lon * k, lat]);
    lines.set(segment, line);
  }
  return [...lines].flatMap(([segment, line]) =>
    evenly(line, metres / M_PER_DEGREE).map(([x, lat]) => ({ lat, lon: x / k, segment })));
}

/** Positions in a square with this size. */
export const SHAPE_SIZE = 1000;
const STEP = 5;

/**
 * Only the shape: north up, without a place or a scale. `visible` is the part that is shared, so that the shape says nothing
 * about the hidden parts. Empty without a line.
 */
export function toShape(visible: RoutePoint[]): [number, number][][] {
  const route = projectRoute(visible, SHAPE_SIZE, 0);
  if (!route) return [];
  return route.lines
    .map((line) => line.split(' ').map((place) => place.split(',').map(Number) as [number, number]))
    .map((line) => evenly(line, STEP).map(([x, y]): [number, number] => [Math.round(x), Math.round(y)]))
    .filter((line) => line.length > 1);
}

/** For drawing in a square with some space around it. */
export function shapeRoute(shape: readonly (readonly Place[])[], size = 1000, pad = 40): Route | null {
  const [first, last] = [shape[0]?.[0], shape.at(-1)?.at(-1)];
  if (!first || !last) return null;
  const scale = (size - 2 * pad) / SHAPE_SIZE;
  const place = ([x, y]: Place): [number, number] => [pad + x * scale, pad + y * scale];
  return { lines: shape.map((line) => line.map((point) => place(point).join(',')).join(' ')), start: place(first), finish: place(last) };
}
