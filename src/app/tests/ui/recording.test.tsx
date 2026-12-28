import { StyleSheet } from 'react-native';
import en from '../../src/locales/en.json';
import nl from '../../src/locales/nl.json';
import { createSqlRunStore } from '../../src/data/sqlRunStore';
import { colors } from '../../src/ui/tokens';
import { closeApp, launch, T0 } from '../support/launch';
import type { Phone } from '../support/native';

jest.mock('expo-location/next', () => require('../support/native').expoLocationNext);
jest.mock('expo-battery', () => require('../support/native').expoBattery);
jest.mock('expo-keep-awake', () => require('../support/native').expoKeepAwake);
jest.mock('expo-sqlite', () => require('../support/native').expoSqlite);
jest.mock('expo-file-system', () => require('../support/native').expoFileSystem);
jest.mock('expo-sharing', () => require('../support/native').expoSharing);
jest.mock('react-native-zip-archive', () => require('../support/native').zipArchive);
jest.mock('expo-secure-store', () => require('../support/native').expoSecureStore);
jest.mock('expo-clipboard', () => require('../support/native').expoClipboard);
jest.mock('@maplibre/maplibre-react-native', () => require('../support/native').mapLibre());
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

beforeEach(() => jest.useFakeTimers({ now: T0 }));
afterEach(async () => {
  await closeApp();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

type App = Awaited<ReturnType<typeof launch>>;
const newPhone = ({ map = false, language = 'en_US' } = {}): Phone => {
  const phone: Phone = jest.requireActual('../support/native').newPhone();
  createSqlRunStore(phone.db).setAlwaysShowsMap(map);
  phone.language = language;
  return phone;
};
async function ready(options: { map?: boolean; language?: string } = {}) {
  const phone = newPhone(options);
  const app = await launch(phone);
  await app.tap('Go');
  return { app, phone };
}
async function recording(options: { map?: boolean; language?: string; type?: string } = {}) {
  const phone = newPhone(options);
  const app = await launch(phone);
  await app.tap('Go');
  if (options.type) await app.fireEvent.press(app.screen.getByRole('radio', { name: options.type }));
  await app.tap('Start');
  return { app, phone };
}
const showOnce = (app: App) => app.tap(en.route.once);
const map = (app: App) => app.native.mapState;
const settingsLink = (app: App) => app.screen.queryByRole('link', { name: en.route.settings });
/** Whether the map is on, and whether it is there. */
const isOn = (app: App) => {
  const on = app.screen.queryByRole('button', { name: en.route.once }) === null;
  expect([app.screen.queryByText(en.record.mapOff) === null, app.screen.queryByRole('switch')]).toEqual([on, null]);
  return [on, map(app).map !== null];
};
const moved = (app: App, userInteraction: boolean) => app.report(() => map(app).map!.onRegionWillChange({ nativeEvent: { userInteraction } }));
const TILE_ERROR = { level: 'error', tag: 'Mbgl-HttpRequest', message: 'Failed to load tile 16/1/1' };

describe('the figures', () => {
  it('are all in white and in the same size, with and without the map', async () => {
    const { app } = await recording();
    await app.run(60, 4);
    const styles = () => {
      const values = [/^\d\.\d\d$/, '1:00', '4:10', /^4:1[1-9]$/].map((value) => app.screen.getByText(value));
      return values.map(({ props }) => { const { fontSize, color } = StyleSheet.flatten(props.style); return [fontSize, color]; });
    };
    expect(styles()).toEqual(Array(4).fill([44, colors.ink]));
    await showOnce(app);
    expect(styles()).toEqual(Array(4).fill([44, colors.ink]));
    app.screen.getByText(en.gps.ok);
    expect(StyleSheet.flatten(app.screen.getByText(en.gps.ok).props.style).color).toBe(colors.ink);
  });

  it('are the current and average pace of a run, and a dash without them', async () => {
    const { app } = await recording();
    app.screen.getByLabelText('Current pace – /km');
    app.screen.getByLabelText('Average pace – /km');
    await app.run(60, 4);
    app.screen.getByLabelText('Current pace 4:10 /km');
    app.screen.getByLabelText(/^Average pace 4:\d\d \/km$/);
    expect(app.screen.queryByLabelText(/speed/i)).toBeNull();
  });

  it('are the speed of a ride, and the pace per 100 m of a swim', async () => {
    let { app } = await recording({ type: 'Cycling' });
    await app.run(60, 8);
    app.screen.getByLabelText('Current speed 28.8 km/h');
    app.screen.getByLabelText(/^Average speed 2\d\.\d km\/h$/);
    expect(app.screen.queryByLabelText(/pace/i)).toBeNull();
    ({ app } = await recording({ type: 'Outdoor swimming' }));
    await app.run(100, 0.8);
    app.screen.getByLabelText('Current pace 2:05 /100 m');
    app.screen.getByLabelText(/^Average pace 2:\d\d \/100 m$/);
    app.screen.getByText('Outdoor swimming');
  });

  it('read the average speed in full in Dutch, where it is shortened', async () => {
    const phone = newPhone({ language: 'nl_NL' });
    createSqlRunStore(phone.db).setLastType('cycling');
    const app = await launch(phone);
    await app.tap('Go');
    await app.tap('Start');
    await app.run(60, 8);
    app.screen.getByLabelText('Huidige snelheid 28,8 km/u');
    app.screen.getByLabelText(/^Gemiddelde snelheid 2\d,\d km\/u$/);
    app.screen.getByText(nl.record.averageSpeed);
  });

  it('lose the current pace when paused, and without GPS, but keep the average', async () => {
    const { app } = await recording();
    await app.run(30, 3);
    await app.tap('Pause');
    app.screen.getByLabelText('Current pace – /km');
    app.screen.getByLabelText(/^Average pace 5:\d\d \/km$/);
    await app.tap('Resume');
    await app.run(20, 3);
    app.screen.getByLabelText('Current pace 5:33 /km');
    for (let i = 0; i < 12; i++) await app.wait(1000);
    app.screen.getByText(en.gps.searching);
    app.screen.getByLabelText('Current pace – /km');
  });

  it('show a dash for the current pace when standing still, also while GPS moves a little', async () => {
    const { app } = await recording();
    await app.run(30, 3);
    for (let s = 0; s < 20; s++) {
      await app.wait(1000);
      await app.position({ coordinates: { latitude: -45 + (90 + (s % 4) - 1.5) / 111195, longitude: -30 } });
    }
    app.screen.getByText(en.gps.ok);
    app.screen.getByLabelText('Current pace – /km');
    app.screen.getByLabelText(/^Average pace \d+:\d\d \/km$/);
  });

  it('stay in the same place when the map comes, and in a pause', async () => {
    const { app } = await recording();
    await app.run(60, 4);
    const rows = () => ['Distance', 'Current pace'].map((name) => {
      const row = JSON.stringify(app.screen.getByLabelText(new RegExp(`^${name}`)).parent!.parent!.toJSON());
      return ['Distance ', 'Time ', 'Current pace ', 'Average pace '].filter((label) => row.includes(`"${label}`));
    });
    const inPairs = [['Distance ', 'Time '], ['Current pace ', 'Average pace ']];
    expect(rows()).toEqual(inPairs);
    await showOnce(app);
    expect(rows()).toEqual(inPairs);
    await app.tap('Pause');
    expect(rows()).toEqual(inPairs);
  });

  it('have the same average on the page of the activity', async () => {
    const { app } = await recording();
    await app.run(300, 3);
    await app.tap('Pause');
    const seconds = (label: string) => { const [, m, s] = /(\d+):(\d\d)/.exec(label)!; return Number(m) * 60 + Number(s); };
    const average = () => seconds(app.screen.getByLabelText(/^Average pace/).props.accessibilityLabel);
    const live = average();
    await app.hold();
    await app.openActivity();
    expect(Math.abs(average() - live)).toBeLessThanOrEqual(3);
  });
});

describe('the map', () => {
  it('is off without the setting, and then nothing is asked from OpenStreetMap', async () => {
    const { app } = await recording();
    await app.run(20);
    expect(isOn(app)).toEqual([false, false]);
    expect(map(app)).toMatchObject({ loaded: false, opened: 0, headers: [] });
    app.screen.getByText('The map is off');
  });

  it('follows the setting, and is only there with a position', async () => {
    const { app } = await recording({ map: true });
    expect(isOn(app)).toEqual([true, false]);
    app.screen.getByText(en.record.mapWaits);
    expect(map(app).loaded).toBe(false);
    await app.run(1);
    expect(isOn(app)).toEqual([true, true]);
    expect(app.screen.queryByText(en.record.mapWaits)).toBeNull();
    app.screen.getByLabelText(en.route.mapAlt);
    app.screen.getByText(en.route.attribution);
  });

  it('is there before the start too, where the runner is, and goes on into the recording', async () => {
    const { app, phone } = await ready({ map: true });
    app.screen.getByText(en.record.mapWaits);
    await app.position({ horizontalAccuracy: 80 });
    expect(isOn(app)).toEqual([true, false]);
    await app.run(5);
    expect(isOn(app)).toEqual([true, true]);
    expect(map(app).markers.position).toEqual(map(app).jumps.at(-1));
    const before = map(app).markers.position;
    await app.run(5);
    expect(map(app).markers.position).not.toEqual(before);
    expect([map(app).markers.start, phone.screenOn]).toEqual([undefined, false]);
    await app.tap('Start');
    // Before the recording has a position of its own.
    expect(isOn(app)).toEqual([true, true]);
    app.screen.getByLabelText('Distance 0.00 km');
  });

  it('is off before the start without the setting, with a way to turn it on', async () => {
    const { app } = await ready();
    await app.run(5);
    expect([isOn(app), map(app).loaded, settingsLink(app) !== null]).toEqual([[false, false], false, true]);
  });

  it('comes back from the settings to the start, with the type and with the map when it was turned on', async () => {
    const { app, phone } = await ready();
    await app.fireEvent.press(app.screen.getByRole('radio', { name: 'Cycling' }));
    for (const turnsOn of [false, true]) {
      await app.run(2);
      await app.fireEvent.press(settingsLink(app)!);
      await app.wait(0);
      expect([app.mode(), app.native.unpausedWatchers()]).toEqual(['unknown', []]);
      if (turnsOn) await app.fireEvent.press(app.screen.getByRole('switch', { name: en.route.show }));
      await app.back();
      await app.run(2);
      expect([app.mode(), isOn(app)]).toEqual(['ready', [turnsOn, turnsOn]]);
      expect(app.screen.getByRole('radio', { name: 'Cycling' }).props.accessibilityState).toMatchObject({ checked: true });
    }
    await app.tap('Start');
    expect(phone.db.getAllSync('SELECT type FROM runs', [])).toEqual([{ type: 'cycling' }]);
    // The settings are for before the start only.
    expect(settingsLink(app)).toBeNull();
  });

  it('that is shown once before the start stays for that recording, and not for the next', async () => {
    const { app, phone } = await ready();
    await showOnce(app);
    await app.run(3);
    expect(isOn(app)).toEqual([true, true]);
    await app.fireEvent.press(app.screen.getByRole('radio', { name: 'Walking' }));
    await app.tap('Start');
    await app.run(3);
    expect(isOn(app)).toEqual([true, true]);
    await app.recreate();
    expect(isOn(app)).toEqual([true, true]);
    await app.tap('Pause');
    await app.hold();
    await app.tap('Go');
    expect([isOn(app)[0], createSqlRunStore(phone.db).alwaysShowsMap()]).toEqual([false, false]);
  });

  it('that is shown once before the start is off again after going back', async () => {
    const { app } = await ready();
    await showOnce(app);
    await app.back();
    await app.tap('Go');
    expect(isOn(app)[0]).toBe(false);
  });

  it('can be shown once during a recording, without changing the setting', async () => {
    const { app, phone } = await recording();
    await app.run(5);
    expect(settingsLink(app)).toBeNull();
    await showOnce(app);
    expect(isOn(app)).toEqual([true, true]);
    expect(createSqlRunStore(phone.db).alwaysShowsMap()).toBe(false);
    // Android makes the screen again during the same recording.
    await app.recreate();
    expect(isOn(app)).toEqual([true, true]);
    await app.tap('Pause');
    expect(isOn(app)).toEqual([true, true]);
    await app.hold();
    await app.go();
    expect(isOn(app)).toEqual([false, false]);
  });

  it('follows the runner with an arrow in the right direction, and the route behind it', async () => {
    const { app } = await recording({ map: true });
    await app.run(150, 3);
    const { markers, jumps, sources, view } = map(app);
    expect(view!.zoom).toBe(16);
    expect(jumps.at(-1)).toEqual(markers.position);
    expect(markers.start![1]).toBeLessThan(markers.position![1]);
    const parts = [...sources.track!, ...sources['track-last']!].map(({ geometry }) => geometry.coordinates.map((part) => part.length));
    expect(parts).toEqual([[100], [51]]);
    expect(sources['track-last']![0]!.geometry.coordinates[0]!.at(-1)).toEqual(markers.position);
    expect(JSON.stringify(app.screen.getByTestId('marker-position', { includeHiddenElements: true }))).toContain('"rotate":"0deg"');
  });

  it.each([['east', 1, '90deg'], ['west', -1, '270deg']])('turns the arrow to the %s', async (_, direction, angle) => {
    const { app } = await recording({ map: true });
    for (let s = 0; s < 15; s++) {
      await app.wait(1000);
      await app.position({ coordinates: { latitude: -45, longitude: -30 + (direction * s * 3) / 78627 } });
    }
    expect(JSON.stringify(app.screen.getByTestId('marker-position', { includeHiddenElements: true }))).toContain(`"rotate":"${angle}"`);
  });

  it('stops following after a touch, and starts again with Follow me', async () => {
    const { app } = await recording({ map: true });
    await app.run(10);
    // Draf moves the map too: that must not stop it.
    await moved(app, false);
    expect(app.screen.queryByRole('button', { name: 'Follow me' })).toBeNull();
    await moved(app, true);
    const before = map(app).jumps.length;
    await app.run(5);
    expect(map(app).jumps).toHaveLength(before);
    await app.tap('Follow me');
    expect(map(app).jumps.at(-1)).toEqual(map(app).markers.position);
    await app.run(2);
    expect(map(app).jumps).toHaveLength(before + 3);
    expect(app.screen.queryByRole('button', { name: 'Follow me' })).toBeNull();
  });

  it('says when it cannot be loaded, while recording and the route go on', async () => {
    const { app } = await recording({ map: true });
    const failed = () => app.screen.queryByText(en.record.mapFailed) !== null;
    await app.run(2);
    await app.report(() => map(app).map!.onDidFinishRenderingFrameFully());
    await app.run(20);
    expect(failed()).toBe(false);
    await app.report(() => map(app).log!(TILE_ERROR));
    expect(failed()).toBe(true);
    await app.run(10);
    app.screen.getByLabelText('Time 0:32');
    expect([failed(), map(app).jumps.at(-1)]).toEqual([true, map(app).markers.position]);
    // The arrow, the start and both lines of the route are still visible.
    for (const id of ['marker-position', 'marker-start', 'layer-track-casing', 'layer-track-line', 'layer-track-last-casing', 'layer-track-last-line']) {
      app.screen.getByTestId(id);
    }
    await app.run(21);
    expect(failed()).toBe(false);
  });

  it('says so too when it never answers, but does not count the time in the background', async () => {
    const { app } = await recording({ map: true });
    const failed = () => app.screen.queryByText(en.record.mapFailed) !== null;
    await app.run(5);
    await app.appState('background');
    await app.run(60);
    await app.appState('active');
    await app.run(5);
    expect(failed()).toBe(false);
    await app.run(8);
    expect(failed()).toBe(true);
    await app.report(() => map(app).map!.onDidFinishRenderingFrameFully());
    await app.wait(1000);
    expect(failed()).toBe(false);
  });

  it('does not move or draw while Draf is not visible', async () => {
    const { app } = await recording({ map: true });
    await app.run(5);
    await app.appState('background');
    const before = map(app).jumps.length;
    await app.run(20);
    expect(map(app).jumps).toHaveLength(before);
    await app.appState('active');
    expect(map(app).jumps).toHaveLength(before + 1);
  });
});

describe('the screen', () => {
  it('stays on only while recording with the map on', async () => {
    const { app, phone } = await recording();
    expect(phone.screenOn).toBe(false);
    await showOnce(app);
    expect(phone.screenOn).toBe(true);
    await app.tap('Pause');
    expect(phone.screenOn).toBe(false);
    await app.tap('Resume');
    expect(phone.screenOn).toBe(true);
    await app.tap('Pause');
    await app.hold();
    expect([app.mode(), phone.screenOn]).toEqual(['idle', false]);
  });

  it('stays on too after Android closed the last screen before Draf could let go of it', async () => {
    const phone = newPhone({ map: true });
    phone.awakeTags.add('recording');
    const app = await launch(phone);
    await app.tap('Go');
    await app.tap('Start');
    expect(phone.screenOn).toBe(true);
  });

  it('turns off as usual without the map, and before the start', async () => {
    const { app, phone } = await recording();
    await app.run(5);
    expect(phone.screenOn).toBe(false);
    const other = newPhone({ map: true });
    await (await launch(other)).tap('Go');
    expect(other.screenOn).toBe(false);
  });
});
