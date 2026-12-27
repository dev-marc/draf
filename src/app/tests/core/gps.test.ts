import { expect, it } from 'vitest';
import type { ControllerView } from '../../src/core/controller';
import { gpsStatus } from '../../src/core/gps';
import { reduce, type RecorderEvent, type RecorderState } from '../../src/core/recorder';
import { fixAt, newRun, T0 } from '../support/fixtures';

const RECEIVED = T0 + 2000;
/** A run with two fixes from GPS time `offset` away from the phone clock, the last received at RECEIVED. */
const view = (acc: number | null, offset = 0, over: Partial<ControllerView> = {}): ControllerView => {
  const events: RecorderEvent[] = [{ type: 'START', run: newRun() },
    ...[1000, 2000].map((ms) => ({ type: 'FIX' as const, fix: fixAt(ms + offset, 0, { acc }) }))];
  return {
    state: events.reduce<RecorderState>(reduce, { phase: 'idle' }),
    saveFailed: false, gpsError: false, lastFixAt: RECEIVED, found: null, ...over,
  };
};

it.each([
  ['equal to', 0], ['an hour ahead of', -3_600_000], ['5 minutes ahead of', -300_000], ['an hour behind', 3_600_000],
])('is searching 10 s after the last receipt, with the phone clock %s GPS time', (_, offset) => {
  expect(gpsStatus(view(5, offset), RECEIVED)).toBe('ok');
  expect(gpsStatus(view(5, offset), RECEIVED + 9_999)).toBe('ok');
  expect(gpsStatus(view(5, offset), RECEIVED + 10_001)).toBe('searching');
});

it('is searching after start and resume, whatever the last fix was', () =>
  expect(gpsStatus(view(5, 0, { lastFixAt: null }), RECEIVED)).toBe('searching'));

it.each([[30, 'ok'], [30.1, 'weak'], [null, 'ok']])('accuracy %s is %s', (acc, status) =>
  expect(gpsStatus(view(acc), RECEIVED + 1)).toBe(status));
