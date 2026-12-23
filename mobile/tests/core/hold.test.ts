import { expect, it } from 'vitest';
import { HOLD_MS, holdProgress } from '../../src/core/hold';

const pressed = 1_700_000_000_000;

it('takes three seconds', () => expect(HOLD_MS).toBe(3000));

it.each([[0, 0], [1500, 0.5]])('is linear: %i ms gives %f', (ms, progress) =>
  expect(holdProgress(pressed, pressed + ms)).toBeCloseTo(progress, 9));

it('is not complete at 2,999 ms and is complete at 3,000 ms', () => {
  expect(holdProgress(pressed, pressed + 2999)).toBeLessThan(1);
  expect(holdProgress(pressed, pressed + 3000)).toBe(1);
});

it('stays between 0 and 1', () => {
  expect(holdProgress(pressed, pressed + 60_000)).toBe(1);
  expect(holdProgress(pressed, pressed - 10)).toBe(0);
});

it('is 0 when not pressed, and treats time 0 as a real press', () => {
  expect(holdProgress(null, pressed)).toBe(0);
  expect(holdProgress(0, 3000)).toBe(1);
});
