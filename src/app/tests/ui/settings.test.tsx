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
jest.mock('@maplibre/maplibre-react-native', () => require('../support/native').mapLibre());
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

type App = Awaited<ReturnType<typeof launch>>;

/** With one run of 5.84 km. */
function phoneIn(language: string): Phone {
  const phone: Phone = { ...jest.requireActual('../support/native').newPhone(), language };
  const store = createSqlRunStore(phone.db);
  const at = T0 - 3_600_000;
  store.createRun(newRun({ id: 'run-1', startedAt: at }));
  for (let i = 0; i <= 1000; i++) store.appendFix('run-1', 0, { ...fixAt(0, i * 5.84), t: at + i * 2000 });
  store.finish('run-1', at + 2_000_000, { elapsedMs: 2_000_000, distanceM: 5840, pointCount: 1001 });
  return phone;
}
const sees = (app: App, text: string | RegExp) => app.screen.queryByText(text) !== null;
const choose = async (app: App, name: string) => {
  await app.fireEvent.press(app.screen.getByRole('radio', { name }));
  await app.wait(0);
};
const chosen = (app: App) => app.screen.getAllByRole('radio')
  .filter((radio) => radio.props.accessibilityState.checked).map((radio) => radio.props.accessibilityLabel as string);
beforeEach(() => {
  jest.useFakeTimers({ now: T0 });
});
afterEach(async () => {
  await closeApp();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

it.each([
  ['nl_NL', true], ['nl_BE', true], ['nl', true], ['nl_NL_#Latn', true],
  ['en_US', false], ['de_DE', false], ['nds_DE', false], ['', false],
])('starts in the language of the phone: %s', async (language, isDutch) => {
  const app = await launch(phoneIn(language));
  expect([sees(app, nl.list.title), sees(app, en.list.title)]).toEqual([isDutch, !isDutch]);
  expect(sees(app, isDutch ? /5,84/ : /5\.84/)).toBe(true);
  expect(app.mode()).toBe('idle'); // Go has the same name in every language
  await app.tap(isDutch ? nl.settings.title : en.settings.title);
  expect(chosen(app)).toEqual([isDutch ? 'Nederlands' : 'English']);
});

it('also explains the phone settings in Dutch on a new Dutch phone', async () => {
  const app = await launch({ ...jest.requireActual('../support/native').freshPhone(), language: 'nl_NL' });
  app.screen.getByRole('header', { name: nl.onboarding.location.title });
});

it('changes everything at once, and keeps the choice after a restart, whatever the phone says', async () => {
  const phone = phoneIn('nl_NL');
  let app = await launch(phone);
  await app.tap(nl.settings.title);
  await choose(app, 'English');
  expect([chosen(app), sees(app, en.settings.language), sees(app, en.settings.noExport)]).toEqual([['English'], true, true]);
  await app.back();
  expect([sees(app, en.list.title), sees(app, /5\.84/)]).toEqual([true, true]);
  app = await launch(phone);
  expect(sees(app, en.list.title)).toBe(true);

  await app.tap(en.settings.title);
  await choose(app, 'Nederlands');
  await app.back();
  await app.go();
  expect(phone.sessions.at(-1)).toMatchObject({ notificationTitle: '0,00 km · 0:00', notificationBody: nl.notification.recording });
  phone.language = 'en_US';
  app = await launch(phone);
  expect(sees(app, nl.record.paused)).toBe(true);
});

it('says when the choice cannot be stored, and uses it until Draf closes', async () => {
  const phone = phoneIn('en_US');
  let app = await launch(phone);
  phone.db.execSync("CREATE TRIGGER full BEFORE INSERT ON settings BEGIN SELECT RAISE(ABORT, 'disk full'); END");
  await app.tap(en.settings.title);
  await choose(app, 'Nederlands');
  expect([sees(app, nl.settings.languageFailed), chosen(app)]).toEqual([true, ['Nederlands']]);
  phone.db.execSync('DROP TRIGGER full');
  await choose(app, 'Nederlands');
  expect(sees(app, nl.settings.languageFailed)).toBe(false);
  phone.db.execSync("DELETE FROM settings WHERE name = 'language'");
  app = await launch(phone);
  expect(sees(app, en.list.title)).toBe(true);
});

it('goes back one page at a time with the back key', async () => {
  const app = await launch(phoneIn('en_US'));
  await app.openExport();
  app.screen.getByText(en.backup.whyTitle);
  await app.back();
  app.screen.getByText(en.settings.language);
  await app.back();
  expect(app.mode()).toBe('idle');
});

it('shows live totals in the notification of a run', async () => {
  const phone = phoneIn('en_US');
  const app = await launch(phone);
  await app.go();
  await app.run(12);
  const titles = phone.sessions.map((session) => session.notificationTitle);
  expect(titles).toEqual(['0.00 km · 0:00', expect.stringMatching(/^0\.01 km · 0:05$/), expect.stringMatching(/^0\.03 km · 0:10$/)]);
  await app.tap('Pause');
  expect(phone.sessions.at(-1)).toMatchObject({ notificationTitle: '0.03 km · 0:12', notificationBody: 'Paused' });
  await app.hold();
  expect(phone.notification).toBeNull();
});

describe('the setting for the map', () => {
  const map = (app: App) => app.screen.getByRole('switch', { name: en.route.show });
  const isOn = (app: App) => map(app).props.accessibilityState.checked as boolean;

  it('is off at first, says what the map does, and is used for each activity, also after a restart', async () => {
    const phone = phoneIn('en_US');
    let app = await launch(phone);
    await app.tap(en.settings.title);
    expect([isOn(app), sees(app, en.route.privacy), sees(app, en.route.hint)]).toEqual([false, true, true]);
    await app.fireEvent.press(map(app));
    expect([isOn(app), app.native.mapState.loaded]).toEqual([true, false]);
    app = await launch(phone);
    await app.openActivity();
    expect([app.screen.queryByRole('button', { name: en.route.once }), app.native.mapState.opened]).toEqual([null, 1]);
  });

  it('stays as it was, with a message, when it cannot be stored', async () => {
    const phone = phoneIn('en_US');
    const app = await launch(phone);
    phone.db.execSync("CREATE TRIGGER full BEFORE INSERT ON settings BEGIN SELECT RAISE(ABORT, 'disk full'); END");
    await app.tap(en.settings.title);
    await app.fireEvent.press(map(app));
    expect([isOn(app), sees(app, en.settings.saveFailed)]).toEqual([false, true]);
  });
});
