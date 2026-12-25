import type * as ReactNative from 'react-native';
import { createSqlRunStore } from '../../src/data/sqlRunStore';
import en from '../../src/locales/en.json';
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
jest.mock('@maplibre/maplibre-react-native', () => require('../support/native').mapLibre());

beforeEach(() => {
  jest.useFakeTimers({ now: T0 });
});
afterEach(async () => {
  await closeApp();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

type App = Awaited<ReturnType<typeof launch>>;

/** Finished runs of 1,500 m in 500 s, with a pause that the stored time leaves out. The live distance is wrong. */
function phoneWith(runs = 1, over: object = {}): Phone {
  const phone: Phone = jest.requireActual('../support/native').newPhone();
  const store = createSqlRunStore(phone.db);
  for (let n = 1; n <= runs; n++) {
    const id = `run-${n}`;
    const at = T0 - n * 3_600_000;
    store.createRun(newRun({ id, startedAt: at }));
    for (let i = 0; i <= 250; i++) store.appendFix(id, 0, { ...fixAt(0, i * 3), ...over, t: at + i * 1000 });
    store.pause(id, at + 250_000);
    store.resume(id, 1, at + 850_000);
    for (let i = 0; i <= 250; i++) store.appendFix(id, 1, { ...fixAt(0, 750 + i * 3), ...over, t: at + 850_000 + i * 1000 });
    store.finish(id, at + 1_100_000, { elapsedMs: 500_000, distanceM: 1777, pointCount: 502 });
  }
  return phone;
}
const label = (app: App, name: string | RegExp) => app.screen.queryByLabelText(name) !== null;
const sees = (app: App, text: string) => app.screen.queryByText(text) !== null;
const has = (app: App, name: string) => app.screen.queryByRole('button', { name }) !== null;
const toggle = async (app: App) => {
  await app.fireEvent.press(app.screen.getByRole('switch', { name: 'Always show map' }));
  await app.wait(0);
};
const isOn = (app: App) =>
  app.screen.getByRole('switch', { name: 'Always show map' }).props.accessibilityState.checked as boolean;
const rendered = (app: App) => app.report(() => app.native.mapState.map!.onDidFinishRenderingMapFully());
const TILE_ERROR = { level: 'error', tag: 'Mbgl', message: 'Failed to load tile 14/8425/5405=>14 for source osm: HTTP status code 403' };

describe('the page of an activity', () => {
  it('shows the figures, without the time of the pause', async () => {
    const app = await launch(phoneWith());
    await app.openActivity();
    app.screen.getByText('Wednesday 23 December 2026');
    for (const figure of ['Distance 1.50 km', 'Time 8:20', 'Moving time 8:20', 'Pace 5:33 /km', 'Moving pace 5:33 /km',
      'Elevation gain 0 m', 'Elevation loss 0 m', 'Km 1, Time 5:33, Pace 5:33, Climb 0 m', 'Km 0.50, Time 2:47, Pace 5:33, Climb 0 m',
      en.route.alt, en.charts.paceAlt, en.charts.elevationAlt]) {
      expect([figure, label(app, figure)]).toEqual([figure, true]);
    }
  });

  it('shows the same distance in the list and on the page', async () => {
    const app = await launch(phoneWith(3));
    for (let i = 0; i < 3; i++) await app.wait(1); // one activity at a time
    expect(app.screen.getAllByText('1.50 km')).toHaveLength(3);
    expect(sees(app, '1.78 km')).toBe(false);
    await app.openActivity(2);
    expect(label(app, 'Distance 1.50 km')).toBe(true);
  });

  it('shows the analysed distance of an activity that was not analysed in the list yet', async () => {
    const app = await launch(phoneWith(8));
    expect(app.screen.getAllByText('1.78 km').length).toBeGreaterThan(0);
    await app.openActivity(7);
    expect(label(app, 'Distance 1.50 km')).toBe(true);
  });

  it('does not analyse other activities during a recording', async () => {
    const phone = phoneWith(8);
    const app = await launch(phone);
    await app.tap('Start');
    const left = () => phone.db.getAllSync<{ n: number }>('SELECT count(*) AS n FROM runs WHERE analyzed = 0 AND ended_at IS NOT NULL', [])[0]!.n;
    const before = left();
    expect(before).toBeGreaterThan(0);
    await app.run(10);
    expect(left()).toBe(before);
  });

  it('never draws a line across a pause, in the route, the charts and the map', async () => {
    const app = await launch(phoneWith());
    await app.openActivity();
    const lines = (name: string) => {
      const paths: string[] = [];
      const collect = (node: { type?: unknown; props: { points?: unknown; d?: unknown }; children: unknown[] }) => {
        if (typeof node.props.d === 'string') paths.push(node.props.d);
        node.children.forEach((child) => typeof child === 'object' && child && collect(child as typeof node));
      };
      collect(app.screen.getByLabelText(name) as never);
      return paths;
    };
    // The elevation has a filled area and a line for each part.
    expect([en.route.alt, en.charts.paceAlt, en.charts.elevationAlt].map((name) => lines(name).length)).toEqual([2, 2, 4]);
    await app.tap('Show map');
    const { route } = app.native.mapState.map!.mapStyle.sources as { route: { data: { geometry: { coordinates: unknown[][] } } } };
    expect(route.data.geometry.coordinates.map((line) => line.length)).toEqual([251, 251]);
  });

  it('shows a dash and an explanation without elevation', async () => {
    const app = await launch(phoneWith(1, { alt: null, mslAlt: null }));
    await app.openActivity();
    expect(label(app, 'Elevation gain –')).toBe(true);
    expect(sees(app, en.charts.noElevation)).toBe(true);
    expect(label(app, en.charts.elevationAlt)).toBe(false);
  });

  it('goes back to the list with the button and with the back key', async () => {
    const app = await launch(phoneWith(2));
    await app.openActivity();
    expect(has(app, 'Start')).toBe(false);
    await app.tap('Back');
    expect(app.mode()).toBe('idle');
    await app.openActivity(1);
    const { DeviceEventEmitter }: typeof ReactNative = require('react-native');
    await app.report(() => DeviceEventEmitter.emit('hardwareBackPress'));
    expect(app.mode()).toBe('idle');
  });

  it('keeps the activity and its download when the analysis fails', async () => {
    const phone = phoneWith();
    // The clock of the phone jumped ten years: longer than any real run.
    phone.db.execSync('UPDATE fixes SET t = t + 315360000000 WHERE segment = 1');
    const app = await launch(phone);
    await app.openActivity();
    expect(sees(app, en.activity.failed)).toBe(true);
    expect(label(app, 'Distance 1.78 km')).toBe(true);
    expect(label(app, 'Time 8:20')).toBe(true);
    expect(label(app, /^Moving/)).toBe(false);
    expect(has(app, 'Download GPX')).toBe(true);
  });
});

describe('the map', () => {
  it('does nothing before the runner agrees', async () => {
    const app = await launch(phoneWith());
    await app.openActivity();
    await app.wait(60_000);
    expect(app.native.mapState).toMatchObject({ loaded: false, opened: 0, headers: [] });
    expect(isOn(app)).toBe(false);
    expect(sees(app, en.route.privacy)).toBe(true);
  });

  it('is only for this visit after Show map', async () => {
    const app = await launch(phoneWith());
    await app.openActivity();
    await app.tap('Show map');
    expect(app.native.mapState.opened).toBe(1);
    expect(app.button('Loading map…').props.accessibilityState.disabled).toBe(true);
    expect(label(app, en.route.alt)).toBe(true); // the line stays until the map is complete
    expect(app.screen.queryByLabelText(en.route.mapAlt)).toBeNull(); // and is the only image to read
    await rendered(app);
    expect(label(app, en.route.alt)).toBe(false);
    expect(label(app, en.route.mapAlt)).toBe(true);
    expect(has(app, 'Show map')).toBe(false);
    expect(sees(app, en.route.attribution)).toBe(true);

    await app.tap('Back');
    await app.openActivity();
    expect(has(app, 'Show map')).toBe(true);
    expect(app.native.mapState.opened).toBe(1);
  });

  it('only asks OpenStreetMap, and says which app it is', async () => {
    const app = await launch(phoneWith());
    await app.openActivity();
    await app.tap('Show map');
    const { map, headers } = app.native.mapState;
    expect(JSON.stringify(map!.mapStyle).match(/https?:[^"]+/g)).toEqual(['https://tile.openstreetmap.org/{z}/{x}/{y}.png']);
    expect(headers).toEqual([{ id: 'user-agent', name: 'User-Agent', value: expect.stringMatching(/^Draf\/local /) }]);
  });

  it('shows at once in every activity after Always show map, also after a restart, until it is turned off', async () => {
    const phone = phoneWith(2);
    let app = await launch(phone);
    await app.openActivity();
    await toggle(app);
    expect([isOn(app), app.native.mapState.opened]).toEqual([true, 1]);

    app = await launch(phone);
    await app.openActivity(1);
    expect([isOn(app), app.native.mapState.opened]).toEqual([true, 1]);
    await rendered(app);
    await toggle(app);
    expect([isOn(app), app.native.mapState.map]).toEqual([false, null]);
    expect(has(app, 'Show map')).toBe(true);

    app = await launch(phone);
    await app.openActivity();
    expect([isOn(app), app.native.mapState.loaded]).toEqual([false, false]);
  });

  it('stays when Always show map is turned on and off while it is there', async () => {
    const app = await launch(phoneWith());
    await app.openActivity();
    await app.tap('Show map');
    await rendered(app);
    for (const on of [true, false]) {
      await toggle(app);
      await app.wait(20_000);
      expect([isOn(app), label(app, en.route.mapAlt), label(app, en.route.alt), sees(app, en.route.failed)])
        .toEqual([on, true, false, false]);
    }
    expect(app.native.mapState.opened).toBe(1);
  });

  it('loads again when it is turned on after it was turned off', async () => {
    const app = await launch(phoneWith());
    await app.openActivity();
    await toggle(app);
    await rendered(app);
    await toggle(app);
    await toggle(app);
    expect(label(app, en.route.alt)).toBe(true);
    await rendered(app);
    expect(label(app, en.route.alt)).toBe(false);
    expect(app.native.mapState.opened).toBe(2);
  });

  it.each([
    ['a tile that fails', (app: App) => app.report(() => app.native.mapState.log!(TILE_ERROR))],
    ['no answer', (app: App) => app.wait(10_000)],
  ])('keeps the line after %s, and can try again', async (_, fail) => {
    const app = await launch(phoneWith());
    await app.openActivity();
    await app.tap('Show map');
    await fail(app);
    expect(sees(app, en.route.failed)).toBe(true);
    expect(sees(app, en.route.privacy)).toBe(false);
    expect(label(app, en.route.alt)).toBe(true);
    expect(app.native.mapState.map).toBeNull();
    await app.tap('Try again');
    expect(app.native.mapState.opened).toBe(2);
    await rendered(app);
    expect(sees(app, en.route.failed)).toBe(false);
    expect(label(app, en.route.mapAlt)).toBe(true);
  });

  it('stays when a tile fails later, and does not repeat the message in the log', async () => {
    const app = await launch(phoneWith());
    await app.openActivity();
    await app.tap('Show map');
    await rendered(app);
    let handled = false;
    await app.report(() => { handled = app.native.mapState.log!(TILE_ERROR); });
    await app.wait(20_000);
    expect(handled).toBe(true);
    expect(label(app, en.route.mapAlt)).toBe(true);
    expect(sees(app, en.route.failed)).toBe(false);
  });
});
