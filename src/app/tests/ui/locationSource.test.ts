import type { LocationSource } from '../../src/core/ports';
import type * as Native from '../support/native';

jest.mock('expo-location/next', () => require('../support/native').expoLocationNext);

let phone: Native.Phone;
let native: typeof Native;
let source: LocationSource;
const onFix = jest.fn();
const onError = jest.fn();

beforeEach(() => {
  jest.useFakeTimers();
  jest.resetModules();
  jest.clearAllMocks();
  native = require('../support/native');
  phone = native.newPhone();
  native.usePhone(phone);
  source = require('../../src/platform/locationSource').locationSource;
});
afterEach(() => { jest.useRealTimers(); });

const expectPaused = () => {
  expect(phone.notification).toBe('Gepauzeerd');
  expect(native.unpausedWatchers()).toEqual([]);
  native.sendPosition(1, 0);
  expect(onFix).not.toHaveBeenCalled();
};

it('starts once per second, and passes on all fields', async () => {
  await source.start(onFix, onError);
  expect(phone.notification).toBe('Opname loopt');
  expect(native.activeWatchers().map((w) => w.interval)).toEqual([1]);
  native.sendPosition(1234, 0);
  expect(onFix).toHaveBeenCalledWith({ t: 1234, lat: -45, lon: -30, alt: 60, mslAlt: 12, acc: 5 });
});

it('pauses, resumes and stops, also twice', async () => {
  await source.start(onFix, onError);
  await source.pause();
  expectPaused();
  await source.resume();
  expect(phone.notification).toBe('Opname loopt');
  expect(native.activeWatchers()).toHaveLength(1);
  await source.stop();
  await source.stop();
  expect(phone.notification).toBeNull();
  expect(native.unpausedWatchers()).toEqual([]);
});

// Who calls pause() after a refusal is up to the app; app.test.tsx checks the two together.
it('a refused resume rejects, and pause() then really pauses it', async () => {
  await source.start(onFix, onError);
  await source.pause();
  phone.watchRefused = true;
  await expect(source.resume()).rejects.toThrow();
  await source.pause();
  expectPaused();
  phone.watchRefused = false;
  source.reviveIfNeeded();
  expectPaused();
});

it('a refused start rejects, and pause() then really pauses it', async () => {
  phone.watchRefused = true;
  await expect(source.start(onFix, onError)).rejects.toThrow();
  await source.pause();
  phone.watchRefused = false;
  source.reviveIfNeeded();
  expectPaused();
});

it('restarts a watcher that Android stopped, when the app returns to the foreground', async () => {
  await source.start(onFix, onError);
  native.activeWatchers().forEach((w) => { w.on = false; });
  source.reviveIfNeeded();
  expect(native.activeWatchers()).toHaveLength(1);
});

describe('after a GPS error', () => {
  /** Restarts since recording began; starting itself needs one, to set the interval. */
  const started = async () => {
    await source.start(onFix, onError);
    const [watcher] = native.activeWatchers();
    const before = watcher!.restarts;
    return () => watcher!.restarts - before;
  };

  it('restarts at once, still at one fix per second, and reports the error', async () => {
    const restarts = await started();
    native.failGps();
    expect(restarts()).toBe(1); // no timer: those may stand still while the screen is off
    expect(onError).toHaveBeenCalledWith('ERR_WATCH');
    expect(native.activeWatchers().map((w) => w.interval)).toEqual([1]);
    native.sendPosition(1234, 0);
    expect(onFix).toHaveBeenCalledTimes(1);
  });

  it('does not keep restarting while GPS keeps failing; the next try is on return to the foreground', async () => {
    const restarts = await started();
    phone.watchFails = true;
    native.failGps();
    await jest.advanceTimersByTimeAsync(60_000);
    expect(restarts()).toBe(1);
    expect(native.activeWatchers()).toEqual([]);

    source.reviveIfNeeded();
    await jest.advanceTimersByTimeAsync(60_000);
    expect(restarts()).toBe(2);

    phone.watchFails = false;
    source.reviveIfNeeded();
    await jest.advanceTimersByTimeAsync(60_000);
    expect(restarts()).toBe(3);
    expect(native.activeWatchers()).toHaveLength(1);
  });

  it('restarts at once again for a new error after GPS has worked', async () => {
    const restarts = await started();
    native.failGps();
    native.sendPosition(1234, 0);
    native.failGps();
    expect(restarts()).toBe(2);
    expect(native.activeWatchers()).toHaveLength(1);
  });

  it('leaves a working watcher alone on return to the foreground', async () => {
    const restarts = await started();
    source.reviveIfNeeded();
    expect(restarts()).toBe(0);
  });
});

it('keeps the service when the app is swiped away, in every state', async () => {
  await source.start(onFix, onError);
  await source.pause();
  await source.resume();
  expect(phone.sessions).toEqual(['Opname loopt', 'Gepauzeerd', 'Opname loopt'].map((notificationBody) =>
    ({ notificationTitle: 'Draf', notificationBody, stopOnTaskRemoved: false })));
});

describe('while the previous session is still stopping', () => {
  const stopping = async (ms: number) => {
    phone.stopTakesMs = ms;
    await source.start(onFix, onError);
    await source.stop();
    phone.sessions = [];
    const result = jest.fn();
    source.start(onFix, onError).then(() => result('started'), () => result('refused'));
    return result;
  };

  it('waits, then starts', async () => {
    const result = await stopping(1000);
    await jest.advanceTimersByTimeAsync(900);
    expect(result).not.toHaveBeenCalled();
    expect(phone.sessions).toEqual([]);
    await jest.advanceTimersByTimeAsync(1000);
    expect(result.mock.calls).toEqual([['started']]);
    expect(phone.notification).toBe('Opname loopt');
    expect(native.activeWatchers()).toHaveLength(1);
  });

  it('does not wait forever', async () => {
    const result = await stopping(Infinity);
    await jest.advanceTimersByTimeAsync(30_000);
    expect(result.mock.calls).toEqual([['refused']]);
    expect(native.unpausedWatchers()).toEqual([]);
  });
});
