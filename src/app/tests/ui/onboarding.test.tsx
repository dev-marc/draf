import { createSqlRunStore } from '../../src/data/sqlRunStore';
import en from '../../src/locales/en.json';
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

const { location, notifications, battery } = en.onboarding;
type App = Awaited<ReturnType<typeof launch>>;

/** A new install: nothing is allowed yet, and the runner allows everything that Android asks. */
const fresh = (over: Partial<Phone> = {}): Phone => ({
  ...(jest.requireActual('../support/native').freshPhone() as Phone),
  location: 'notGranted', notificationsAllowed: false,
  answers: { location: 'full', notificationsAllowed: true }, ...over,
});

const at = (app: App, step: number) => app.screen.getByText(`Step ${step} of 5`);
const isOver = (app: App) => app.mode() === 'idle' && app.screen.queryByText(/^Step /) === null;
/** The map stays off, and the last step only explains. */
async function finishExport(app: App) {
  at(app, 4);
  app.screen.getByRole('header', { name: en.onboarding.map.title });
  await app.tap('Continue');
  at(app, 5);
  app.screen.getByRole('header', { name: en.onboarding.export.title });
  app.screen.getByText(en.onboarding.export.how);
  await app.tap('Got it');
}
async function comeBack(app: App) {
  await app.appState('background');
  await app.appState('active');
  await app.wait(0);
}

beforeEach(() => {
  jest.useFakeTimers({ now: T0 });
});

afterEach(async () => {
  await closeApp();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

it('sets everything up, ends at the activities and never comes back', async () => {
  const phone = fresh();
  const app = await launch(phone);
  at(app, 1);
  app.screen.getByText(location.trust);
  expect(app.mode()).toBe('unknown');
  await app.tap('Allow location');
  app.screen.getByText(new RegExp(location.right));
  await app.tap('Continue');

  at(app, 2);
  app.screen.getByText(notifications.trust);
  app.screen.getByRole('header', { name: notifications.title });
  await app.tap('Allow notifications');
  app.screen.getByText(new RegExp(notifications.right));
  await app.tap('Continue');

  at(app, 3);
  app.screen.getByText(battery.trust);
  await app.tap('Open settings');
  expect(app.openSettings).toHaveBeenCalledTimes(1);
  expect(app.screen.queryByText(battery.wrong)).toBeNull();
  phone.batteryLimited = false;
  await comeBack(app);
  app.screen.getByText(new RegExp(battery.right));
  await app.tap('Continue');
  await finishExport(app);
  expect(isOver(app)).toBe(true);
  expect(phone.notification).toBeNull();
  expect(isOver(await launch(phone))).toBe(true);
});

it.each([1, 2, 3, 4, 5])('closes for good with Skip on step %i', async (step) => {
  const phone = fresh({ answers: {} });
  const app = await launch(phone);
  for (const change of ['Allow location', 'Allow notifications', 'Open settings'].slice(0, step - 1)) {
    await app.tap(change);
    if (change === 'Open settings') await comeBack(app);
    await app.tap('Continue anyway');
  }
  if (step === 5) await app.tap('Continue');
  at(app, step);
  await app.tap('Skip');
  expect(isOver(app)).toBe(true);
  expect(isOver(await launch(phone))).toBe(true);
});

it.each(['reduced', 'notGranted'] as const)('says what is missing with location access "%s", until it is right', async (answer) => {
  const phone = fresh({ answers: { location: answer } });
  const app = await launch(phone);
  expect(app.screen.queryByText(location.wrong)).toBeNull();
  await app.tap('Allow location');
  app.screen.getByText(location.wrong);
  app.screen.getByText(location.fix);
  app.button('Continue anyway');
  await app.tap('Open settings');
  expect(app.openSettings).toHaveBeenCalledTimes(1);
  phone.location = 'full';
  await comeBack(app);
  app.screen.getByText(new RegExp(location.right));
  expect(app.screen.queryByText(location.wrong)).toBeNull();
  expect(app.screen.queryByRole('button', { name: 'Continue anyway' })).toBeNull();
});

it('goes on with everything still wrong; Start then still guards the precise location', async () => {
  const phone = fresh({ answers: {} });
  const app = await launch(phone);
  await app.tap('Allow location');
  await app.tap('Continue anyway');
  await app.tap('Allow notifications');
  app.screen.getByText(notifications.wrong);
  await app.tap('Continue anyway');
  await app.tap('Open settings');
  await comeBack(app);
  app.screen.getByText(battery.wrong);
  await app.tap('Continue anyway');
  await finishExport(app);
  expect(isOver(app)).toBe(true);

  await app.go();
  expect(app.mode()).toBe('idle');
  app.screen.getByText(en.permission.location);
  phone.answers = { location: 'full', notificationsAllowed: true };
  await app.go();
  expect(app.mode()).toBe('recording');
});

it('shows a setting as done when it was right from the start', async () => {
  const app = await launch(fresh({ location: 'full', notificationsAllowed: true, batteryLimited: false }));
  for (const step of [1, 2, 3]) {
    at(app, step);
    await app.tap('Continue');
  }
  await finishExport(app);
  expect(isOver(app)).toBe(true);
});

it('notices that a setting was changed back', async () => {
  const phone = fresh({ location: 'full' });
  const app = await launch(phone);
  app.button('Continue');
  phone.location = 'reduced';
  await comeBack(app);
  app.button('Allow location');
});

it('starts again at step one when it was not finished', async () => {
  const phone = fresh();
  const app = await launch(phone);
  await app.tap('Allow location');
  await app.tap('Continue');
  at(app, 2);
  const again = await launch(phone);
  at(again, 1);
  again.button('Continue');
});

it('still closes when the choice cannot be stored', async () => {
  const phone = fresh();
  const app = await launch(phone);
  phone.db.execSync("CREATE TRIGGER full BEFORE INSERT ON settings BEGIN SELECT RAISE(ABORT, 'disk full'); END");
  await app.tap('Skip');
  expect(isOver(app)).toBe(true);
});

it('counts a setting that cannot be read as wrong, and lets the runner go on', async () => {
  const phone = fresh({ location: 'full', notificationsAllowed: true });
  const app = await launch(phone);
  await app.tap('Continue');
  await app.tap('Continue');
  Object.defineProperty(phone, 'batteryLimited', { get: () => { throw new Error('no battery'); } });
  await app.tap('Open settings');
  await comeBack(app);
  expect(app.screen.queryByText(new RegExp(battery.right))).toBeNull();
  app.screen.getByText(battery.wrong);
  await app.tap('Continue anyway');
  await finishExport(app);
  expect(isOver(app)).toBe(true);
});

it('waits for the check when the runner returns, and ignores an older one', async () => {
  const phone = fresh({ location: 'full', notificationsAllowed: true });
  const app = await launch(phone);
  await app.tap('Continue');
  await app.tap('Continue');
  const answers: ((limited: boolean) => void)[] = [];
  Object.defineProperty(phone, 'batteryLimited', {
    get: () => new Promise((resolve) => { answers.push(resolve); }),
  });
  await app.tap('Open settings');
  await comeBack(app);
  await comeBack(app);
  expect(answers).toHaveLength(2);
  expect(app.screen.queryByText(battery.wrong)).toBeNull();
  await app.report(() => answers[1]!(false));
  app.screen.getByText(new RegExp(battery.right));
  await app.report(() => answers[0]!(true));
  app.screen.getByText(new RegExp(battery.right));
  expect(app.screen.queryByText(battery.wrong)).toBeNull();
});

it('starts again at step one when Android rebuilds the screen', async () => {
  const app = await launch(fresh());
  await app.tap('Allow location');
  await app.tap('Continue');
  at(app, 2);
  await app.recreate();
  at(app, 1);
  app.button('Continue');
});

it('goes on when Android cannot open the settings', async () => {
  const app = await launch(fresh());
  await app.tap('Allow location');
  await app.tap('Continue');
  await app.tap('Allow notifications');
  await app.tap('Continue');
  app.openSettings.mockRejectedValueOnce(new Error('no settings'));
  await app.tap('Open settings');
  app.screen.getByText(battery.wrong);
  app.button('Continue anyway');
});

it('shows an interrupted recording first', async () => {
  const phone = fresh();
  const app = await launch(phone);
  await app.tap('Skip');
  await app.go();
  await app.run(5);
  // As when the choice could not be stored.
  phone.db.execSync("UPDATE settings SET value = 1 WHERE name = 'onboarding'");
  const again = await launch(phone);
  expect(again.mode()).toBe('paused');
  await again.hold();
  at(again, 1);
});

describe('the step about the map', () => {
  const { map } = en.onboarding;
  async function atMap(phone: Phone) {
    const app = await launch(phone);
    for (let i = 0; i < 3; i++) await app.tap('Continue');
    at(app, 4);
    const option = (name: string) => app.screen.getByRole('radio', { name });
    return Object.assign(app, {
      choose: (name: string) => app.fireEvent.press(option(name)),
      chosen: () => [map.without, map.with].map((name) => option(name).props.accessibilityState.checked),
      setting: () => createSqlRunStore(phone.db).alwaysShowsMap(),
    });
  }
  const ready = () => fresh({ location: 'full', notificationsAllowed: true, batteryLimited: false });

  it('starts without a map, explains it, and contacts nothing', async () => {
    const app = await atMap(ready());
    expect(app.chosen()).toEqual([true, false]);
    app.screen.getByText(en.route.privacy);
    await app.choose(map.with);
    expect([app.chosen(), app.setting()]).toEqual([[false, true], false]);
    await app.tap('Continue');
    expect([app.setting(), app.native.mapState.loaded]).toEqual([true, false]);
  });

  it('leaves the map off after Continue without a choice, and after Skip', async () => {
    const app = await atMap(ready());
    await app.tap('Continue');
    expect(app.setting()).toBe(false);
    const other = await atMap(ready());
    await other.choose(map.with);
    await other.tap('Skip');
    expect([isOver(other), other.setting()]).toEqual([true, false]);
  });
});
