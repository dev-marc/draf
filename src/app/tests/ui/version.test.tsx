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

const mockVersion = { VERSION: '0.1', BUILD: 12, PULL_REQUEST: null as number | null };
jest.mock('../../src/version', () => mockVersion);

const newPhone = (): Phone => jest.requireActual('../support/native').newPhone();

beforeEach(() => {
  jest.useFakeTimers({ now: T0 });
});

afterEach(async () => {
  await closeApp();
  mockVersion.PULL_REQUEST = null;
  jest.restoreAllMocks();
  jest.useRealTimers();
});

it('shows the version and build number on the main screen, but not while recording or paused', async () => {
  const app = await launch(newPhone());
  app.screen.getByText('Draf 0.1 · build 12');
  await app.tap('Start');
  await app.run(5);
  expect(app.screen.queryByText(/build 12/, { includeHiddenElements: true })).toBeNull();
  await app.tap('Pause');
  expect(app.screen.queryByText(/build 12/, { includeHiddenElements: true })).toBeNull();
  await app.hold();
  app.screen.getByText('Draf 0.1 · build 12');
  await app.tap('Backup');
  expect(app.screen.queryByText(/build 12/, { includeHiddenElements: true })).toBeNull();
});

it('names the pull request in a test build', async () => {
  mockVersion.PULL_REQUEST = 7;
  const app = await launch(newPhone());
  app.screen.getByText('Draf 0.1 · PR 7 · build 12');
});
