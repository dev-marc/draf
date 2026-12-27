import type * as ReactNative from 'react-native';
import { createSqlRunStore } from '../../src/data/sqlRunStore';
import en from '../../src/locales/en.json';
import { fixAt, newRun } from '../support/fixtures';
import { ACTIVITY, closeApp, launch, T0 } from '../support/launch';
import type { Phone } from '../support/native';

jest.mock('expo-location/next', () => require('../support/native').expoLocationNext);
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

const text = en.deleteActivity;

/** run-1 is the newest. The last run has no GPS points. Runs in `backedUp` were in a confirmed backup. */
function phoneWith(runs: number, backedUp: string[] = []): Phone {
  const phone: Phone = jest.requireActual('../support/native').newPhone();
  const store = createSqlRunStore(phone.db);
  for (let n = 1; n <= runs; n++) {
    const at = T0 - n * 3_600_000;
    const points = n === runs ? 0 : 3;
    store.createRun(newRun({ id: `run-${n}`, startedAt: at }));
    for (let i = 0; i < points; i++) store.appendFix(`run-${n}`, 0, { ...fixAt(0, i * 5), t: at + 1000 + i * 1000 });
    store.finish(`run-${n}`, at + 60_000, { elapsedMs: 60_000, distanceM: 10, pointCount: points });
  }
  if (backedUp.length > 0) store.confirmBackup(backedUp, T0);
  return phone;
}

async function start(phone: Phone) {
  const app = await launch(phone);
  const RN: typeof ReactNative = require('react-native');
  const toast = jest.mocked(RN.ToastAndroid.show);
  const { screen } = app;
  return {
    ...app, toast,
    sees: (words: string) => screen.queryByText(words) !== null,
    /** The page has the first button with this name; the dialog is drawn after it. */
    ask: () => app.tap(text.open),
    confirm: async () => {
      const buttons = screen.getAllByRole('button', { name: text.confirm });
      await app.fireEvent.press(buttons[buttons.length - 1]!);
      await app.wait(0);
    },
    listed: () => screen.queryAllByRole('button', { name: ACTIVITY }).length,
    stored: () => phone.db.getAllSync<{ id: string }>('SELECT id FROM runs ORDER BY id', []).map((run) => run.id),
  };
}

it('deletes only after confirming, then shows the list and a toast', async () => {
  const app = await start(phoneWith(3));
  await app.openActivity(1);
  await app.ask();
  expect(app.sees(text.title)).toBe(true);
  expect(app.stored()).toEqual(['run-1', 'run-2', 'run-3']);
  await app.confirm();
  expect(app.stored()).toEqual(['run-1', 'run-3']);
  expect([app.mode(), app.listed()]).toEqual(['idle', 2]);
  expect(app.toast.mock.calls).toEqual([[text.done, expect.anything()]]);
});

it('deletes an activity without GPS points', async () => {
  const app = await start(phoneWith(2));
  await app.openActivity(1);
  await app.ask();
  await app.confirm();
  expect(app.stored()).toEqual(['run-1']);
});

it('says what is lost, depending on the backup', async () => {
  const app = await start(phoneWith(3, ['run-1']));
  for (const [index, backedUp] of [[0, true], [1, false]] as const) {
    await app.openActivity(index);
    await app.ask();
    expect([app.sees(text.backedUp), app.sees(text.notBackedUp)]).toEqual([backedUp, !backedUp]);
    await app.tap(text.cancel);
    await app.back();
  }
});

it.each([
  ['Cancel', (app: Awaited<ReturnType<typeof start>>) => app.tap(text.cancel)],
  // Android gives the back button to the open dialog, not to the page.
  ['the back button', (app: Awaited<ReturnType<typeof start>>) => {
    let modal = app.screen.getByText(text.title);
    while (!modal.props.onRequestClose) modal = modal.parent!;
    return app.fireEvent(modal, 'requestClose');
  }],
])('only closes the dialog with %s', async (_, close) => {
  const app = await start(phoneWith(2));
  await app.openActivity();
  await app.ask();
  await close(app);
  expect([app.sees(text.title), app.screen.queryByRole('button', { name: en.name.change }) !== null]).toEqual([false, true]);
  expect(app.stored()).toHaveLength(2);
  expect(app.toast).not.toHaveBeenCalled();
});

it('stays on the page with a message when the storage fails, and can try again', async () => {
  const phone = phoneWith(2);
  const app = await start(phone);
  await app.openActivity();
  phone.db.execSync("CREATE TRIGGER full BEFORE DELETE ON runs BEGIN SELECT RAISE(ABORT, 'disk full'); END");
  await app.ask();
  await app.confirm();
  expect([app.sees(text.failed), app.sees(text.title), app.screen.queryByRole('button', { name: en.name.change }) !== null]).toEqual([true, false, true]);
  expect(app.stored()).toHaveLength(2);
  expect(app.toast).not.toHaveBeenCalled();

  phone.db.execSync('DROP TRIGGER full');
  await app.ask();
  expect(app.sees(text.failed)).toBe(false);
  await app.confirm();
  expect([app.mode(), app.stored()]).toEqual(['idle', ['run-2']]);
});

it('hides the backup reminder when fewer than five activities are missing', async () => {
  const app = await start(phoneWith(5));
  expect(app.sees('5 activities are not in an export yet.')).toBe(true);
  await app.openActivity();
  await app.ask();
  await app.confirm();
  expect(app.sees('4 activities are not in an export yet.')).toBe(false);
  expect(app.screen.queryByRole('button', { name: en.backup.dismiss })).toBeNull();
});
