import { describe, expect, it } from 'vitest';
import { haversineM } from '../../src/core/analysis/geo';
import { isUsable } from '../../src/core/distance';
import { fixAt } from '../support/fixtures';

const at = (lat: number, lon: number) => fixAt(0, 0, { lat, lon });

describe('haversineM', () => {
  it.each([
    ['one degree north', at(0, 0), at(1, 0), 111_195],
    ['one degree east at 60 degrees north, half as long', at(60, 0), at(60, 1), 55_597],
    ['across the date line', at(0, 179.9995), at(0, -179.9995), 111.195],
    ['a quarter of the globe', at(0, 0), at(0, 90), 10_007_557],
  ])('%s', (_, a, b, metres) => {
    expect(haversineM(a, b) / metres).toBeCloseTo(1, 3);
    expect(haversineM(b, a)).toBeCloseTo(haversineM(a, b), 6);
  });

  it('is 0 for the same point and not NaN for opposite points', () => {
    expect(haversineM(at(52, 5), at(52, 5))).toBe(0);
    expect(haversineM(at(0, 0), at(0, 180)) / 20_015_115).toBeCloseTo(1, 3);
  });
});

it.each([[0, true], [30, true], [30.01, false], [500, false], [null, true]])(
  'accuracy %s m is usable: %s', (acc, usable) => expect(isUsable(fixAt(0, 0, { acc }))).toBe(usable));
