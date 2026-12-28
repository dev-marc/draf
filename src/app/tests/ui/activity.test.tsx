import { createSqlRunStore } from '../../src/data/sqlRunStore';
import { defaultName } from '../../src/core/runName';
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
  await app.fireEvent.press(app.screen.getByRole('switch', { name: en.route.show }));
  await app.wait(0);
};
const isOn = (app: App) =>
  app.screen.getByRole('switch', { name: en.route.show }).props.accessibilityState.checked as boolean;
const rendered = (app: App) => app.report(() => app.native.mapState.map!.onDidFinishRenderingMapFully());
const TILE_ERROR = { level: 'error', tag: 'Mbgl', message: 'Failed to load tile 14/8425/5405=>14 for source osm: HTTP status code 403' };

describe('the page of an activity', () => {
  it('shows the figures, without the time of the pause', async () => {
    const app = await launch(phoneWith());
    await app.openActivity();
    app.screen.getByText('Wednesday 23 December 2026');
    for (const figure of ['Distance 1.50 km', 'Moving time 8:20', 'Moving pace 5:33 /km', 'Total time 8:20', 'Average pace 5:33 /km',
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
    await app.go();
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
    await toggle(app);
    const { route } = app.native.mapState;
    expect(route.map(({ geometry }) => geometry.coordinates.map((line) => line.length))).toEqual([[251, 251]]);
  });

  it('shows the same moving time and pace as the list for a run with a stop, and also the total time', async () => {
    const phone = phoneWith();
    // No pause: ten minutes at a traffic light.
    phone.db.execSync(`UPDATE fixes SET segment = 0; DELETE FROM segments WHERE seq = 1;
      UPDATE segments SET ended_at = ended_at + 850000; UPDATE runs SET elapsed_ms = 1100000`);
    const app = await launch(phone);
    await app.wait(1);
    const [, time, pace] = /moving time ([\d:]+), moving pace ([\d:]+) per/.exec(app.button(/, moving time /).props.accessibilityLabel as string)!;
    expect(sees(app, '18:20')).toBe(false);
    await app.openActivity();
    expect([label(app, `Moving time ${time}`), label(app, `Moving pace ${pace} /km`), label(app, 'Total time 18:20')]).toEqual([true, true, true]);
    expect(time).not.toBe('18:20');
  });

  it('shows nothing about elevation without altitude data', async () => {
    const app = await launch(phoneWith(1, { alt: null, mslAlt: null }));
    await app.openActivity();
    expect(label(app, 'Moving time 8:20')).toBe(true);
    for (const words of [en.activity.gain, en.activity.loss, en.charts.elevation, en.splits.climb]) {
      // The heads of the splits are hidden from screen readers, and are only found this way.
      expect([words, app.screen.queryByText(words, { includeHiddenElements: true })]).toEqual([words, null]);
    }
    expect([label(app, en.charts.elevationAlt), label(app, 'Km 1, Time 5:33, Pace 5:33')]).toEqual([false, true]);
  });

  it('goes back to the list with the back key', async () => {
    const app = await launch(phoneWith(2));
    await app.openActivity();
    expect(has(app, 'Go')).toBe(false);
    await app.back();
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
    expect(label(app, 'Total time 8:20')).toBe(true);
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

  it('is only for this visit when it is turned on here', async () => {
    const app = await launch(phoneWith());
    await app.openActivity();
    await toggle(app);
    expect([isOn(app), app.native.mapState.opened, sees(app, en.route.loading)]).toEqual([true, 1, true]);
    expect(label(app, en.route.alt)).toBe(true); // the line stays until the map is complete
    expect(app.screen.queryByLabelText(en.route.mapAlt)).toBeNull(); // and is the only image to read
    await rendered(app);
    expect(label(app, en.route.alt)).toBe(false);
    expect(label(app, en.route.mapAlt)).toBe(true);
    expect(sees(app, en.route.attribution)).toBe(true);

    await app.back();
    await app.openActivity();
    expect([isOn(app), app.native.mapState.opened]).toEqual([false, 1]);
  });

  it('only asks OpenStreetMap, and says which app it is', async () => {
    const app = await launch(phoneWith());
    await app.openActivity();
    await toggle(app);
    const { map, headers } = app.native.mapState;
    expect(JSON.stringify(map!.mapStyle).match(/https?:[^"]+/g)).toEqual(['https://tile.openstreetmap.org/{z}/{x}/{y}.png']);
    expect(headers).toEqual([{ id: 'user-agent', name: 'User-Agent', value: expect.stringMatching(/^Draf\/local /) }]);
  });

  it('shows at once when the setting is on, and turning it off here is only for this visit', async () => {
    const phone = phoneWith(2);
    createSqlRunStore(phone.db).setAlwaysShowsMap(true);
    const app = await launch(phone);
    await app.openActivity();
    expect([isOn(app), app.native.mapState.opened]).toEqual([true, 1]);
    await rendered(app);
    await toggle(app);
    expect([isOn(app), app.native.mapState.map, label(app, en.route.alt)]).toEqual([false, null, true]);
    await app.back();
    await app.openActivity(1);
    expect([isOn(app), app.native.mapState.opened]).toEqual([true, 2]);
    expect(createSqlRunStore(phone.db).alwaysShowsMap()).toBe(true);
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
    await toggle(app);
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
    await toggle(app);
    await rendered(app);
    let handled = false;
    await app.report(() => { handled = app.native.mapState.log!(TILE_ERROR); });
    await app.wait(20_000);
    expect(handled).toBe(true);
    expect(label(app, en.route.mapAlt)).toBe(true);
    expect(sees(app, en.route.failed)).toBe(false);
  });
});

describe('the name', () => {
  const words = en.name;
  const title = (app: App, name: string) => app.screen.queryByRole('header', { name }) !== null;
  const given = (phone: Phone) => defaultName(createSqlRunStore(phone.db).listFinished()[0]!);
  const input = (app: App) => app.screen.getByDisplayValue(/./);
  async function change(app: App, name: string) {
    await app.tap(words.change);
    await app.fireEvent.changeText(input(app), name);
    await app.tap(words.save);
  }
  const stored = (phone: Phone) => createSqlRunStore(phone.db).listFinished()[0]!.name;

  it('is the title of the page, can be changed, and is then in the list and the GPX file', async () => {
    const phone = phoneWith(2);
    const app = await launch(phone);
    await app.openActivity();
    expect([title(app, given(phone)), stored(phone)]).toEqual([true, null]);
    await change(app, '  Hills  with Kim ');
    expect([title(app, 'Hills with Kim'), stored(phone), sees(app, words.title)]).toEqual([true, 'Hills with Kim', false]);
    await app.tap('Download GPX');
    const [uri] = app.native.expoSharing.shareAsync.mock.calls.at(-1)!;
    expect(phone.files.get(uri)!.content).toContain('<name>Hills with Kim</name>');
    await app.back();
    expect(app.screen.getAllByRole('button', { name: /^Road running, Hills with Kim, / })).toHaveLength(1);
  });

  it('is the one from Draf again after emptying it, and that one is never stored', async () => {
    const phone = phoneWith();
    const app = await launch(phone);
    await app.openActivity();
    for (const typed of ['', '   ', given(phone)]) {
      await change(app, 'Hills');
      expect(stored(phone)).toBe('Hills');
      await change(app, typed);
      expect([title(app, given(phone)), stored(phone)]).toEqual([true, null]);
    }
  });

  it('stays after Cancel and the back key', async () => {
    const phone = phoneWith();
    const app = await launch(phone);
    await app.openActivity();
    for (const leave of [() => app.tap(words.cancel), () => app.fireEvent(app.screen.getByText(words.title), 'requestClose')]) {
      await app.tap(words.change);
      expect(input(app).props.maxLength).toBe(60);
      await app.fireEvent.changeText(input(app), 'Hills');
      await leave();
      await app.wait(0);
      expect([sees(app, words.title), title(app, given(phone)), stored(phone)]).toEqual([false, true, null]);
    }
  });

  it('says so when it cannot be stored, and can try again', async () => {
    const phone = phoneWith();
    const app = await launch(phone);
    await app.openActivity();
    phone.db.execSync("CREATE TRIGGER full BEFORE UPDATE ON runs BEGIN SELECT RAISE(ABORT, 'disk full'); END");
    await change(app, 'Hills');
    expect([sees(app, words.failed), title(app, 'Hills')]).toEqual([true, false]);
    phone.db.execSync('DROP TRIGGER full');
    await app.tap(words.save);
    expect([title(app, 'Hills'), stored(phone)]).toEqual([true, 'Hills']);
  });
});

it('shows the moving time and pace in the list, and dashes when they are not known', async () => {
  const phone = phoneWith();
  const store = createSqlRunStore(phone.db);
  store.createRun(newRun({ id: 'empty', startedAt: T0 - 9 * 3_600_000 }));
  store.finish('empty', T0 - 8 * 3_600_000, { elapsedMs: 60_000, distanceM: 0, pointCount: 0 });
  const app = await launch(phone);
  await app.wait(1);
  expect([sees(app, '5:33'), app.screen.getAllByText('–').length]).toEqual([true, 2]);
  app.button(/, 1\.50 km, moving time 8:20, moving pace 5:33 per kilometre$/);
  app.button(/, 0\.00 km$/);
});
