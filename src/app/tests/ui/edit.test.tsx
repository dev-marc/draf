import type * as ReactNative from 'react-native';
import { createSqlRunStore } from '../../src/data/sqlRunStore';
import en from '../../src/locales/en.json';
import { fixAt, newRun } from '../support/fixtures';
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
jest.mock('react-native-safe-area-context', () => ({
  ...require('react-native-safe-area-context/jest/mock').default,
  useSafeAreaInsets: () => ({ top: 30, bottom: 48, left: 0, right: 0 }),
}));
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

type Node = { type?: unknown; props: Record<string, unknown>; children: unknown[] | null };

/** Opens the edit view of an activity of ten minutes. */
async function start() {
  const phone: Phone = jest.requireActual('../support/native').newPhone();
  const store = createSqlRunStore(phone.db);
  const at = T0 - 3_600_000;
  store.createRun(newRun({ id: 'run', startedAt: at }));
  for (let i = 0; i <= 600; i++) store.appendFix('run', 0, { ...fixAt(0, i * 5), t: at + i * 1000 });
  store.finish('run', at + 600_000, { elapsedMs: 600_000, distanceM: 3000, pointCount: 601 });
  const app = await launch(phone);
  const RN: typeof ReactNative = require('react-native');
  await app.openActivity();
  await app.tap(en.edit.title);
  const all = (from: Node): Node[] => [from, ...(from.children ?? []).flatMap((child) => (typeof child === 'object' && child ? all(child as Node) : []))];
  const words = (from: Node): string[] => (from.children ?? []).flatMap((child) => (typeof child === 'string' ? [child] : words(child as Node)));
  /** The window in front of the activity. */
  const view = () => {
    const json = app.screen.toJSON() as unknown as Node | Node[];
    return [json].flat().flatMap(all).find(({ type }) => type === 'Modal')!;
  };
  const scroll = () => all(view()).find(({ type }) => type === 'RCTScrollView')!;
  const flat = (node: Node) => RN.StyleSheet.flatten(node.props.style as object) as Record<string, unknown>;
  return {
    app, phone, RN, all, view, flat,
    scrolling: () => words(scroll()),
    /** What stays in its place. */
    fixed: () => words(view()).slice(words(scroll()).length),
    description: () => createSqlRunStore(phone.db).loadRun('run')!.run.description,
    isOpen: () => app.screen.queryByLabelText(en.edit.description) !== null,
  };
}

it('has the fields in their order, and Cancel and Save outside the part that scrolls', async () => {
  const edit = await start();
  const headings = [en.edit.title, en.edit.name, en.edit.description, en.gear.title, en.labels.title, en.images.title];
  expect(edit.scrolling().filter((text) => headings.includes(text))).toEqual(headings);
  // The type is the first field: right after the title.
  expect(edit.scrolling().slice(0, 2)).toEqual([en.edit.title, en.type.label]);
  expect(edit.fixed()).toEqual([en.edit.cancel, en.edit.save]);
});

it('fills the screen, between the status bar and the navigation bar', async () => {
  const { view, all, flat } = await start();
  const [, page] = all(view());
  expect(flat(page!)).toMatchObject({ flex: 1, backgroundColor: '#0B0B0C', paddingTop: 30 });
  expect(all(view()).some((node) => flat(node)?.paddingBottom === 16 + 48)).toBe(true);
});

it('keeps the footer right above the keyboard', async () => {
  const { app, RN, view, all, flat } = await start();
  const page = () => all(view())[1]!;
  const send = (name: string, screenY: number) => app.report(() => RN.DeviceEventEmitter.emit(name, { duration: 0, endCoordinates: { screenX: 0, screenY, width: 360, height: 252 } }));
  await app.report(() => (page().props.onLayout as (event: object) => void)({ persist() {}, nativeEvent: { layout: { x: 0, y: 0, width: 360, height: 800 } } }));
  await send('keyboardDidShow', 500);
  // The keyboard covers 300, of which the footer already leaves 48 free.
  expect(flat(page()).paddingBottom).toBe(300 - 48);
  await send('keyboardDidHide', 800);
  expect(flat(page()).paddingBottom).toBe(0);
});

it('says in the footer that saving failed, and keeps what was typed', async () => {
  const { app, phone, fixed, scrolling, description, isOpen } = await start();
  await app.fireEvent.changeText(app.screen.getByLabelText(en.edit.description), 'Windy.');
  phone.db.execSync("CREATE TRIGGER full BEFORE UPDATE ON runs BEGIN SELECT RAISE(ABORT, 'disk full'); END");
  await app.tap(en.edit.save);
  expect(fixed()).toEqual([en.edit.failed, en.edit.cancel, en.edit.save]);
  expect(scrolling()).not.toContain(en.edit.failed);
  expect([app.screen.getByLabelText(en.edit.description).props.value, description()]).toEqual(['Windy.', null]);
  phone.db.execSync('DROP TRIGGER full');
  await app.tap(en.edit.save);
  expect([description(), isOpen(), app.mode()]).toEqual(['Windy.', false, 'activity']);
});

it('goes back to the activity without saving, and from there to the list', async () => {
  const { app, view, description, isOpen } = await start();
  for (const leave of [() => app.tap(en.edit.cancel), () => app.report(() => (view().props.onRequestClose as () => void)())]) {
    if (!isOpen()) await app.tap(en.edit.title);
    await app.fireEvent.changeText(app.screen.getByLabelText(en.edit.description), 'Windy.');
    await leave();
    expect([description(), isOpen(), app.mode()]).toEqual([null, false, 'activity']);
  }
  await app.back();
  expect(app.mode()).toBe('idle');
});
