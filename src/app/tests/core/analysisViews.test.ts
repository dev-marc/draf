import { describe, expect, it } from 'vitest';
import type { TrackPoint } from '../../src/core/analysis/analyze';
import { toLines, type ChartRow } from '../../src/core/analysis/chart';
import { routeBounds, routeLines } from '../../src/core/analysis/route';

const at = (lat: number, lon: number, segment = 0) => ({ lat, lon, segment }) as TrackPoint;

describe('the route on the map', () => {
  it('has a line per segment, so that a pause is never drawn', () => {
    expect(routeLines([at(1, 2), at(3, 4), at(5, 6, 1), at(7, 8, 1), at(9, 9, 2)]))
      .toEqual([[[2, 1], [4, 3]], [[6, 5], [8, 7]]]);
  });

  it('fits in the area that is shown', () => {
    expect(routeBounds([at(52, 5), at(52.1, 5.2)])).toEqual([5, 52, 5.2, 52.1].map((n) => expect.closeTo(n, 9)));
  });

  it('gives a very short route about 200 m of surroundings', () => {
    const [west, south, east, north] = routeBounds([at(60, 5), at(60, 5)]);
    expect((north - south) * 111_195).toBeCloseTo(222, 0);
    expect((east - west) * 111_195 * Math.cos(Math.PI / 3)).toBeCloseTo(222, 0);
  });
});

it('a chart line never crosses missing values', () => {
  const row = (km: number, pace: number | null) => ({ km, pace, ele: null }) as ChartRow;
  const rows = [row(0, null), row(1, 300), row(2, 310), row(3, null), row(4, 320), row(5, null), row(6, 330), row(7, 340)];
  expect(toLines(rows, 'pace').map((line) => line.map((p) => p.km))).toEqual([[1, 2], [6, 7]]);
  expect(toLines(rows, 'ele')).toEqual([]);
});
