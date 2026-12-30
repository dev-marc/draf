import { within } from '@testing-library/react-native/pure';
import { StyleSheet } from 'react-native';
import { createSqlRunStore } from '../../src/data/sqlRunStore';
import en from '../../src/locales/en.json';
import nl from '../../src/locales/nl.json';
import { fixAt, newRun } from '../support/fixtures';
import { closeApp, launch, T0 } from '../support/launch';
import type { Phone } from '../support/native';

jest.mock('expo-location/next', () => require('../support/native').expoLocationNext);
jest.mock('expo-battery', () => require('../support/native').expoBattery);
jest.mock('expo-sqlite', () => require('../support/native').expoSqlite);
jest.mock('expo-file-system', () => require('../support/native').expoFileSystem);
jest.mock('expo-sharing', () => require('../support/native').expoSharing);
jest.mock('react-native-zip-archive', () => require('../support/native').zipArchive);
jest.mock('expo-secure-store', () => require('../support/native').expoSecureStore);
jest.mock('expo-clipboard', () => require('../support/native').expoClipboard);
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
// Not part of the preset: the real one looks for the native module.
jest.mock('react-native/Libraries/Components/ToastAndroid/ToastAndroid', () => ({
  __esModule: true, default: { SHORT: 0, show: jest.fn() },
}));
jest.mock('@maplibre/maplibre-react-native', () => require('../support/native').mapLibre());

beforeEach(() => {
  jest.useFakeTimers({ now: T0 });
});
afterEach(async () => {
  await closeApp();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

const text = en.trim;
/** The recording started an hour ago, at 17:35:01 on the clock of the phone. */
const START = T0 - 3_600_000;

/** 200 s at 3 m/s, and then 400 s at 1 m/s because the runner forgot to stop. */
function phoneWith(points = 601): Phone {
  const phone: Phone = jest.requireActual('../support/native').newPhone();
  const store = createSqlRunStore(phone.db);
  store.createRun(newRun({ startedAt: START }));
  for (let i = 0; i < points; i++) store.appendFix('run-1', 0, { ...fixAt(0, i <= 200 ? i * 3 : 400 + i), t: START + i * 1000 });
  store.pause('run-1', START + 600_000);
  store.finish('run-1', START + 600_000, { elapsedMs: 600_000, distanceM: 1000, pointCount: points });
  return phone;
}

async function start(phone: Phone) {
  const app = await launch(phone);
  const { ToastAndroid } = require('react-native') as typeof import('react-native');
  const slider = () => app.screen.getByRole('adjustable');
  const at = (pageX: number, locationX = pageX) => ({ nativeEvent: { pageX, locationX } });
  return Object.assign(app, {
    toast: ToastAndroid.show as jest.Mock,
    sees: (what: string) => app.screen.queryAllByText(what).length > 0,
    slider,
    /** What the slider says. */
    end: () => slider().props.accessibilityValue.text,
    openTrim: async () => {
      await app.openActivity();
      await app.fromMenu(text.title);
      // The thumb is 28 wide, so 600 s are 600 wide.
      await app.fireEvent(slider(), 'layout', { nativeEvent: { layout: { width: 628 } } });
    },
    /** To a time in the recording, with the slider 50 from the left side of the screen. */
    drag: async (seconds: number, release = true) => {
      await app.fireEvent(slider(), 'responderGrant', at(50 + 14 + 600, 14 + 600));
      await app.fireEvent(slider(), 'responderMove', at(50 + 14 + seconds));
      if (release) await app.fireEvent(slider(), 'responderRelease', at(50 + 14 + seconds));
      await app.wait(0);
    },
    isOff: (name: string) => app.button(name).props.accessibilityState.disabled as boolean,
    stored: () => createSqlRunStore(phone.db).loadRun('run-1')!,
    /** The button in the dialog comes after the one of the page. */
    confirm: async () => {
      await app.fireEvent.press(app.screen.getAllByRole('button', { name: text.action }).at(-1)!);
      await app.wait(0);
    },
  });
}
const lossOf = (template: string, time: string, distance: string) => template.replace('{{time}}', time).replace('{{distance}}', distance);

it('deletes the chosen end after a confirmation, and shows the shorter activity', async () => {
  const app = await start(phoneWith());
  await app.openTrim();
  expect([app.sees(text.hint), app.sees(text.end), app.end(), app.isOff(text.action), app.isOff(text.later), app.isOff(text.earlier)])
    .toEqual([true, true, '17:45:01', true, true, false]);
  expect(app.screen.queryAllByTestId('gone')).toHaveLength(0);

  await app.drag(200);
  expect([app.end(), app.sees('17:38:21'), app.sees('3:20'), app.sees('0.60'), app.sees(lossOf(text.loss, '6:40', '0.40 km'))]).toEqual([
    '17:38:21', true, true, true, true,
  ]);
  expect(app.sees(text.gone)).toBe(true);
  const { left } = StyleSheet.flatten(app.screen.getByTestId('thumb', { includeHiddenElements: true }).props.style) as { left: string };
  expect(parseFloat(left)).toBeCloseTo(100 / 3);
  expect(app.screen.queryAllByTestId('gone')).toHaveLength(1);
  const before = app.stored();

  await app.tap(text.action);
  expect([app.sees(text.confirmTitle), app.sees(lossOf(text.confirm, '6:40', '0.40 km')), app.sees(text.cloud), app.sees(text.export)]).toEqual([true, true, false, false]);
  expect(app.stored()).toEqual(before);
  await app.confirm();
  expect(app.mode()).toBe('activity');
  expect([app.sees('0.60 km'), app.screen.queryAllByText('3:20').length > 0, app.sees('10:00')]).toEqual([true, true, false]);
  expect(app.toast.mock.calls).toEqual([[text.done, expect.anything()]]);
  expect([app.stored().run.elapsedMs, app.stored().segments[0]!.fixes.length]).toEqual([200_000, 201]);
  // Also in the list.
  await app.back();
  expect(app.sees('0.60 km')).toBe(true);
});

it('shows while dragging where the end will be, but cannot trim before the finger is gone', async () => {
  const app = await start(phoneWith());
  await app.openTrim();
  await app.drag(300, false);
  expect([app.end(), app.sees('0.70'), app.isOff(text.action)]).toEqual(['17:40:01', true, true]);
  await app.fireEvent(app.slider(), 'responderTerminate', {});
  expect([app.end(), app.isOff(text.action)]).toEqual(['17:40:01', false]);
});

it('cannot trim during a second drag either', async () => {
  const app = await start(phoneWith());
  await app.openTrim();
  await app.drag(300);
  expect(app.isOff(text.action)).toBe(false);
  await app.drag(200, false);
  expect([app.end(), app.isOff(text.action), app.sees('0.60')]).toEqual(['17:38:21', true, true]);
});

it('shows the figures that will be stored, also when those of the whole recording say something else', async () => {
  const phone: Phone = jest.requireActual('../support/native').newPhone();
  const store = createSqlRunStore(phone.db);
  store.createRun(newRun({ startedAt: START }));
  // Up and down over 2 m after 200 s: standing still in the whole recording, but moving when only a few seconds of it stay.
  for (let i = 0; i <= 600; i++) store.appendFix('run-1', 0, { ...fixAt(0, i <= 200 ? i * 3 : 600 + (i % 2) * 2), t: START + i * 1000 });
  store.pause('run-1', START + 600_000);
  store.finish('run-1', START + 600_000, { elapsedMs: 600_000, distanceM: 600, pointCount: 601 });
  const app = await start(phone);
  await app.openTrim();
  await app.drag(208, false);
  const shown = () => app.screen.queryAllByText(/^0\.\d\d$/).map(({ props }) => props.children);
  const estimate = shown();
  await app.fireEvent(app.slider(), 'responderRelease', {});
  const [figure] = shown();
  expect(estimate).not.toEqual([figure]);
  await app.tap(text.action);
  await app.confirm();
  expect(app.sees(`${figure} km`)).toBe(true);
  expect((app.stored().run.distanceM / 1000).toFixed(2)).toBe(figure);
});

it('can scroll the confirmation, so that its buttons can be reached with large text', async () => {
  const app = await start(phoneWith());
  await app.openTrim();
  await app.drag(200);
  await app.tap(text.action);
  for (const button of [app.screen.getAllByRole('button', { name: text.action }).at(-1)!, app.button(text.cancel)]) {
    let part = button.parent;
    while (part && !/ScrollView/.test(String(part.type))) part = part.parent;
    expect(part).not.toBeNull();
    // The scroll view of the dialog, not of the page.
    expect(within(part!).queryByText(text.cancel)).not.toBeNull();
    expect(within(part!).queryByRole('adjustable')).toBeNull();
  }
});

it('moves 10 seconds with the buttons and a screen reader, and never past the ends', async () => {
  const app = await start(phoneWith());
  await app.openTrim();
  await app.tap(text.earlier);
  await app.tap(text.earlier);
  expect(app.end()).toBe('17:44:41');
  await app.tap(text.later);
  expect([app.end(), app.isOff(text.action)]).toEqual(['17:44:51', false]);
  const step = (actionName: string) => app.fireEvent(app.slider(), 'accessibilityAction', { nativeEvent: { actionName } });
  await step('increment');
  expect([app.end(), app.isOff(text.later), app.isOff(text.action)]).toEqual(['17:45:01', true, true]);
  await step('increment');
  expect(app.end()).toBe('17:45:01');
  await step('decrement');
  expect(app.end()).toBe('17:44:51');
  // Two points always stay.
  await app.drag(-500);
  expect([app.end(), app.isOff(text.earlier), app.isOff(text.action)]).toEqual(['17:35:02', true, false]);
  await app.drag(5000);
  expect([app.end(), app.isOff(text.action)]).toEqual(['17:45:01', true]);
});

it('changes nothing after Cancel and after going back', async () => {
  const app = await start(phoneWith());
  await app.openTrim();
  const before = app.stored();
  await app.drag(200);
  await app.tap(text.action);
  await app.tap(text.cancel);
  expect([app.sees(text.confirmTitle), app.end()]).toEqual([false, '17:38:21']);
  await app.back();
  expect([app.mode(), app.sees('1.00 km')]).toEqual(['activity', true]);
  expect(app.stored()).toEqual(before);
  expect(app.toast).not.toHaveBeenCalled();
  await app.back();
  expect(app.mode()).toBe('idle');
});

it('keeps the chosen end and says so when saving fails, and can try again', async () => {
  const phone = phoneWith();
  const app = await start(phone);
  await app.openTrim();
  const before = app.stored();
  await app.drag(200);
  phone.db.execSync("CREATE TRIGGER full BEFORE UPDATE ON runs BEGIN SELECT RAISE(ABORT, 'disk full'); END");
  await app.tap(text.action);
  await app.confirm();
  expect([app.sees(text.failed), app.sees(text.confirmTitle), app.end()]).toEqual([true, false, '17:38:21']);
  expect(app.stored()).toEqual(before);
  expect(app.toast).not.toHaveBeenCalled();
  phone.db.execSync('DROP TRIGGER full');
  await app.tap(text.action);
  expect(app.sees(text.failed)).toBe(false);
  await app.confirm();
  expect([app.mode(), app.stored().run.elapsedMs]).toEqual(['activity', 200_000]);
});

it('mentions an export only when the activity is in one', async () => {
  const phone = phoneWith();
  createSqlRunStore(phone.db).confirmBackup(['run-1'], T0);
  const app = await start(phone);
  await app.openTrim();
  await app.drag(200);
  await app.tap(text.action);
  expect([app.sees(text.export), app.sees(text.cloud)]).toEqual([true, false]);
});

it.each([0, 1])('cannot be chosen for an activity with %d GPS points', async (points) => {
  const app = await start(phoneWith(points));
  await app.openActivity();
  await app.tap('More');
  expect(app.isOff(text.title)).toBe(true);
  expect(app.isOff(en.deleteActivity.open)).toBe(false);
});

it('asks nothing from OpenStreetMap until the runner shows the map, which then has both parts', async () => {
  const app = await start(phoneWith());
  await app.openTrim();
  await app.drag(200);
  expect([app.sees(en.record.mapOff), app.native.mapState.opened, app.native.mapState.loaded]).toEqual([true, 0, false]);
  await app.tap(en.route.once);
  await app.wait(100);
  const { mapState } = app.native;
  expect([app.sees(en.record.mapOff), mapState.opened]).toEqual([false, 1]);
  const lines = (id: string) => (mapState.sources[id]![0] as unknown as { geometry: { coordinates: number[][][] } }).geometry.coordinates;
  expect([lines('route')[0]!.length, lines('gone')[0]!.length]).toEqual([201, 401]);
  expect(lines('gone')[0]![0]).toEqual(lines('route')[0]!.at(-1));
  // The end mark follows, and the view stays that of the whole route.
  expect(mapState.marks.at(-1)).toEqual(lines('route')[0]!.at(-1));
  const { bounds } = mapState.view as unknown as { bounds: number[] };
  expect(bounds[3]).toBeCloseTo(lines('gone')[0]!.at(-1)![1]!, 6);
});

it('is in Dutch on a Dutch phone', async () => {
  const app = await start(Object.assign(phoneWith(), { language: 'nl-NL' }));
  await app.fireEvent.press(app.screen.getAllByRole('button', { name: / december 2026 \d\d:\d\d$/i })[0]!);
  await app.wait(0);
  await app.fromMenu(nl.trim.title);
  await app.tap(nl.trim.earlier);
  expect([app.sees(nl.trim.newEnd), app.sees(lossOf(nl.trim.loss, '0:10', '0,01 km'))]).toEqual([true, true]);
});
