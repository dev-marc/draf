import type * as ReactNative from 'react-native';
import en from '../../src/locales/en.json';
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

const newPhone = (): Phone => jest.requireActual('../support/native').newPhone();
const stored = (phone: Phone, table: string) => phone.db.getAllSync(`SELECT * FROM ${table}`, []);

async function ready() {
  const phone = newPhone();
  const app = await launch(phone);
  await app.tap('Go');
  expect(app.mode()).toBe('ready');
  const RN: typeof ReactNative = require('react-native');
  return { phone, app, pressBack: () => app.report(() => RN.DeviceEventEmitter.emit('hardwareBackPress')) };
}

it('Go only searches for GPS: nothing is recorded, stored or in the notifications', async () => {
  const { phone, app } = await ready();
  app.screen.getByText('Searching for GPS…');
  await app.run(20);
  app.screen.getByText('GPS good');
  // Only the types: there are no figures yet.
  expect(app.screen.queryByLabelText(/^(Time|Distance) /)).toBeNull();
  expect(app.screen.getAllByRole('radio')).toHaveLength(8);
  await app.position({ horizontalAccuracy: 60 });
  app.screen.getByText('GPS weak');
  await app.wait(11_000);
  app.screen.getByText('Searching for GPS…');
  expect([phone.notification, phone.sessions, stored(phone, 'runs'), stored(phone, 'fixes')]).toEqual([null, [], [], []]);
  expect(app.native.activeWatchers().map(({ interval }) => interval)).toEqual([1]);
});

it('Start begins the time and distance, without anything from before', async () => {
  const { phone, app } = await ready();
  await app.run(30);
  const from = Date.now();
  await app.tap('Start');
  expect([app.mode(), phone.notification]).toEqual(['recording', 'Recording']);
  app.screen.getByLabelText('Time 0:00');
  await app.run(10);
  app.screen.getByLabelText('Time 0:10');
  app.screen.getByLabelText('Distance 0.03 km');
  expect(phone.db.getAllSync<{ t: number }>('SELECT t FROM fixes', []).every(({ t }) => t >= from)).toBe(true);
  expect(app.native.activeWatchers()).toHaveLength(1);
});

it('Start works without a position', async () => {
  const { app } = await ready();
  await app.tap('Start');
  expect(app.mode()).toBe('recording');
});

it('goes back with the button and with the back key, and turns GPS off', async () => {
  const { phone, app, pressBack } = await ready();
  for (const back of [() => app.back(), pressBack]) {
    await app.run(3);
    await back();
    expect([app.mode(), app.native.unpausedWatchers(), stored(phone, 'runs')]).toEqual(['idle', [], []]);
    await app.tap('Go');
  }
});

it('turns GPS off while Draf is not visible, and on again afterwards', async () => {
  const { app } = await ready();
  await app.run(3);
  await app.appState('background');
  await app.wait(0);
  expect(app.native.unpausedWatchers()).toEqual([]);
  await app.appState('active');
  await app.wait(0);
  expect([app.mode(), app.native.activeWatchers().length]).toEqual(['ready', 1]);
  app.screen.getByText('Searching for GPS…');
  await app.run(1);
  app.screen.getByText('GPS good');
});

it('keeps GPS off after leaving in the background', async () => {
  const { app } = await ready();
  await app.appState('background');
  await app.back();
  await app.appState('active');
  await app.wait(0);
  expect([app.mode(), app.native.unpausedWatchers()]).toEqual(['idle', []]);
});

it('goes on searching when the run cannot start, and explains', async () => {
  const { phone, app } = await ready();
  phone.db.execSync("CREATE TRIGGER full BEFORE INSERT ON runs BEGIN SELECT RAISE(ABORT, 'disk full'); END");
  await app.tap('Start');
  app.screen.getByText(en.record.startFailed);
  expect([app.mode(), phone.notification, app.native.activeWatchers().length]).toEqual(['ready', null, 1]);
  phone.db.execSync('DROP TRIGGER full');
  await app.tap('Start');
  expect(app.mode()).toBe('recording');
});

it('warns that notifications are off before the run', async () => {
  const app = await launch({ ...newPhone(), notificationsAllowed: false });
  await app.tap('Go');
  app.screen.getByText(en.permission.notifications);
});
