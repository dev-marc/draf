import type * as ReactNative from 'react-native';
import { createSqlRunStore } from '../../src/data/sqlRunStore';
import en from '../../src/locales/en.json';
import nl from '../../src/locales/nl.json';
import { newRun } from '../support/fixtures';
import { closeApp, launch, T0 } from '../support/launch';
import type { Phone } from '../support/native';

jest.mock('expo-location/next', () => require('../support/native').expoLocationNext);
jest.mock('expo-sqlite', () => require('../support/native').expoSqlite);
jest.mock('expo-file-system', () => require('../support/native').expoFileSystem);
jest.mock('expo-sharing', () => require('../support/native').expoSharing);
jest.mock('react-native-zip-archive', () => require('../support/native').zipArchive);
jest.mock('expo-secure-store', () => require('../support/native').expoSecureStore);
jest.mock('expo-clipboard', () => require('../support/native').expoClipboard);
jest.mock('expo-crypto', () => require('../support/native').expoCrypto);
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('react-native/Libraries/Components/ToastAndroid/ToastAndroid', () => ({
  __esModule: true, default: { SHORT: 0, show: jest.fn() },
}));
jest.mock('@maplibre/maplibre-react-native', () => require('../support/native').mapLibre());

beforeEach(() => jest.useFakeTimers({ now: T0 }));
afterEach(async () => {
  await closeApp();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

const text = en.statistics;

/** Already analysed, without GPS points, so that the figures stay as they are. The total time is longer than the moving time. */
function phoneWith(runs: [startedAt: number, km: number, minutes: number][]): Phone {
  const phone: Phone = jest.requireActual('../support/native').newPhone();
  const store = createSqlRunStore(phone.db);
  runs.forEach(([startedAt, km, minutes], n) => {
    store.createRun(newRun({ id: `run-${n}`, startedAt }));
    store.finish(`run-${n}`, startedAt + minutes * 60_000, { elapsedMs: minutes * 90_000, distanceM: km * 1000, pointCount: 0 });
    store.saveAnalysis(`run-${n}`, { distanceM: km * 1000, movingS: minutes * 60 });
  });
  return phone;
}
/** Two in December, none in November, one in October 2026. */
const RUNS: Parameters<typeof phoneWith>[0] = [
  [Date.UTC(2026, 9, 14, 8), 5, 30], [Date.UTC(2026, 11, 2, 8), 10, 50], [Date.UTC(2026, 11, 20, 8), 2, 14],
];

async function start(phone: Phone) {
  const app = await launch(phone);
  const RN: typeof ReactNative = require('react-native');
  const label = (name: string) => app.screen.queryByLabelText(name) !== null;
  const arrow = (name: string) => app.button(name).props.accessibilityState as { disabled: boolean };
  const touch = (pageX: number, pageY: number) => ({ nativeEvent: { pageX, pageY } });
  return Object.assign(app, {
    label,
    sees: (words: string) => app.screen.queryByText(words) !== null,
    disabled: () => [arrow(text.previous).disabled, arrow(text.next).disabled],
    rows: () => app.screen.queryAllByRole('button', { name: / 2026 \d\d:\d\d, / }),
    pressBack: () => app.report(() => RN.DeviceEventEmitter.emit('hardwareBackPress')),
    /** Whether it counted as a swipe. */
    swipe: async (dx: number, dy = 0) => {
      const { props } = app.screen.getByTestId('statistics');
      props.onStartShouldSetResponderCapture(touch(200, 300));
      if (!props.onMoveShouldSetResponderCapture(touch(200 + dx, 300 + dy))) return false;
      await app.report(() => props.onResponderRelease(touch(200 + dx, 300 + dy)));
      return true;
    },
  });
}

it('opens on the current month, with its totals and activities', async () => {
  const app = await start(phoneWith(RUNS));
  await app.tap(text.title);
  expect([app.sees('December 2026'), app.sees('2 activities')]).toEqual([true, true]);
  // 64 minutes for 12 km.
  expect([app.label('Distance 12.00 km'), app.label('Moving time 1:04:00'), app.label('Moving pace 5:20 /km')]).toEqual([true, true, true]);
  expect(app.rows()).toHaveLength(2);
  expect(app.disabled()).toEqual([false, true]);
});

it('shows a dash when the moving time is not known, and still counts the distance', async () => {
  const phone = phoneWith([[Date.UTC(2026, 11, 2, 8), 10, 50]]);
  phone.db.execSync('UPDATE runs SET moving_s = NULL');
  const app = await start(phone);
  await app.tap(text.title);
  expect([app.label('Distance 10.00 km'), app.label('Moving time –'), app.label('Moving pace –')]).toEqual([true, true, true]);
});

it('goes through the months with the arrows, also through one without activities', async () => {
  const app = await start(phoneWith(RUNS));
  await app.tap(text.title);
  await app.tap(text.previous);
  expect([app.sees('November 2026'), app.sees(text.none), app.label('Distance 0.00 km'), app.label('Moving pace –')]).toEqual([true, true, true, true]);
  await app.tap(text.previous);
  expect([app.sees('October 2026'), app.sees('1 activity'), app.label('Distance 5.00 km')]).toEqual([true, true, true]);
  expect(app.disabled()).toEqual([true, false]);
  await app.tap(text.next);
  expect(app.sees('November 2026')).toBe(true);
});

it('goes through the months by swiping, but not while scrolling or past the ends', async () => {
  const app = await start(phoneWith(RUNS));
  await app.tap(text.title);
  expect(await app.swipe(-120)).toBe(true);
  expect(app.sees('December 2026')).toBe(true);
  expect([await app.swipe(30, 200), await app.swipe(10)]).toEqual([false, false]);
  await app.swipe(30);
  expect(app.sees('December 2026')).toBe(true);
  await app.swipe(120, 20);
  expect(app.sees('November 2026')).toBe(true);
  await app.swipe(120);
  await app.swipe(120);
  expect(app.sees('October 2026')).toBe(true);
  await app.swipe(-120);
  expect(app.sees('November 2026')).toBe(true);
});

it('returns to the same month from an activity, and forgets it after leaving', async () => {
  const app = await start(phoneWith(RUNS));
  await app.tap(text.title);
  await app.tap(text.previous);
  await app.tap(text.previous);
  await app.fireEvent.press(app.rows()[0]!);
  await app.wait(0);
  expect(app.screen.queryByRole('button', { name: en.name.change }) !== null).toBe(true);
  await app.pressBack();
  expect(app.sees('October 2026')).toBe(true);
  await app.pressBack();
  expect(app.mode()).toBe('idle');
  await app.tap(text.title);
  expect(app.sees('December 2026')).toBe(true);
});

it('counts again after an activity was deleted, also when it was the only one in the first month', async () => {
  const app = await start(phoneWith(RUNS));
  await app.tap(text.title);
  await app.tap(text.previous);
  await app.tap(text.previous);
  await app.fireEvent.press(app.rows()[0]!);
  await app.wait(0);
  await app.tap(en.deleteActivity.open);
  await app.fireEvent.press(app.screen.getAllByRole('button', { name: en.deleteActivity.confirm }).at(-1)!);
  await app.wait(0);
  expect([app.sees('December 2026'), app.rows().length, app.disabled()]).toEqual([true, 2, [true, true]]);
});

it('works without any activity', async () => {
  const app = await start(phoneWith([]));
  await app.tap(text.title);
  expect([app.sees('December 2026'), app.sees(text.none), app.disabled()]).toEqual([true, true, [true, true]]);
  await app.back();
  expect(app.mode()).toBe('idle');
});

it('is in Dutch too', async () => {
  const phone = phoneWith(RUNS);
  phone.language = 'nl_NL';
  const app = await start(phone);
  await app.tap(nl.statistics.title);
  expect([app.sees('december 2026'), app.sees('2 activiteiten'), app.label('Beweegtempo 5:20 /km')]).toEqual([true, true, true]);
});
