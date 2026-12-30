import { createSqlRunStore } from '../../src/data/sqlRunStore';
import { defaultName } from '../../src/core/runName';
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
/** What a screen reader finds on the page of an activity, from top to bottom. */
const labelsIn = (app: App) => app.screen.getAllByLabelText(/./).map(({ props }) => String(props.accessibilityLabel));
/** Fills in every detail of a run. */
function describeRun(phone: Phone, id = 'run-1'): void {
  const store = createSqlRunStore(phone.db);
  const gear = store.saveGear({ id: 'g', kind: 'shoes', name: 'Comet', startKm: 0 }, T0);
  store.editRun(id, { type: 'road', name: null, description: 'Windy.', labels: ['draf:race', 'Hills'], gear }, null, T0, ['draf:race', 'Hills']);
}
const DETAILS = ['Date: 23 Dec 2026', 'Description: Windy.', 'Gear: Comet', 'labels: Race, Hills'];
const showOnce = (app: App) => app.tap(en.route.once);
/** With the map on, there is nothing about it being off. */
const isOn = (app: App) => {
  const off = [has(app, en.route.once), sees(app, en.record.mapOff), sees(app, en.route.privacy), app.screen.queryByRole('link', { name: en.route.settings }) !== null];
  expect(new Set(off).size).toBe(1);
  expect(app.screen.queryByRole('switch')).toBeNull();
  return !off[0];
};
const rendered = (app: App) => app.report(() => app.native.mapState.map!.onDidFinishRenderingMapFully());
const TILE_ERROR = { level: 'error', tag: 'Mbgl', message: 'Failed to load tile 14/8425/5405=>14 for source osm: HTTP status code 403' };

describe('the page of an activity', () => {
  it('shows the figures, without the time of the pause', async () => {
    const app = await launch(phoneWith());
    await app.openActivity();
    for (const figure of ['Date: 23 Dec 2026', /^Start: \d\d:\d\d$/, 'Distance 1.50 km', 'Moving time 8:20', 'Moving pace 5:33 /km', 'Total time 8:20', 'Average pace 5:33 /km',
      'Elevation gain 0 m', 'Elevation loss 0 m', 'Km 1, Time 5:33, Pace 5:33, Climb 0 m', 'Km 0.50, Time 2:47, Pace 5:33, Climb 0 m',
      en.route.alt, en.charts.paceAlt, en.charts.elevationAlt]) {
      expect([figure, label(app, figure)]).toEqual([figure, true]);
    }
  });

  it('has the date, start and description above the figures, and the gear and labels between the map and the charts', async () => {
    const phone = phoneWith();
    describeRun(phone);
    const app = await launch(phone);
    await app.openActivity();
    const order = ['Date: 23 Dec 2026', 'Description: Windy.', 'Distance 1.50 km', en.route.alt, 'Gear: Comet', 'labels: Race, Hills', en.charts.paceAlt];
    expect(labelsIn(app).filter((name) => order.includes(name))).toEqual(order);
    expect(labelsIn(app).findIndex((name) => name.startsWith('Start: '))).toBe(labelsIn(app).indexOf('Date: 23 Dec 2026') + 1);
    for (const name of DETAILS) expect([name, app.screen.getByLabelText(name).props.accessible]).toEqual([name, true]);
  });

  it('has only the date and start when nothing else is filled in', async () => {
    const app = await launch(phoneWith());
    await app.openActivity();
    expect([label(app, /^Date: /), label(app, /^Start: /)]).toEqual([true, true]);
    for (const heading of [en.edit.description, en.gear.title, en.labels.title]) expect([heading, sees(app, heading)]).toEqual([heading, false]);
  });

  it('has the gear and labels below the figures of an activity without GPS points', async () => {
    const phone = phoneWith();
    describeRun(phone);
    phone.db.execSync("DELETE FROM fixes; UPDATE runs SET point_count = 0, distance_m = 0 WHERE id = 'run-1'");
    const app = await launch(phone);
    await app.openActivity();
    app.screen.getByText(en.activity.noPointsText);
    const order = ['Description: Windy.', 'Total time 8:20', 'Gear: Comet', 'labels: Race, Hills'];
    expect(labelsIn(app).filter((name) => order.includes(name))).toEqual(order);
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
    await showOnce(app);
    const { sources } = app.native.mapState;
    expect(sources.route!.map(({ geometry }) => geometry.coordinates.map((line) => line.length))).toEqual([[251, 251]]);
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
    describeRun(phone);
    // The clock of the phone jumped ten years: longer than any real run.
    phone.db.execSync('UPDATE fixes SET t = t + 315360000000 WHERE segment = 1');
    const app = await launch(phone);
    await app.openActivity();
    expect(sees(app, en.activity.failed)).toBe(true);
    expect(label(app, 'Distance 1.78 km')).toBe(true);
    expect(label(app, 'Total time 8:20')).toBe(true);
    expect(label(app, /^Moving/)).toBe(false);
    expect(labelsIn(app).filter((name) => [...DETAILS, 'Total time 8:20'].includes(name))).toEqual([
      'Date: 23 Dec 2026', 'Description: Windy.', 'Total time 8:20', 'Gear: Comet', 'labels: Race, Hills',
    ]);
    expect(app.button(en.share.open).props.accessibilityState).toMatchObject({ disabled: true });
    await app.fromMenu('Download GPX');
    expect(app.native.expoSharing.shareAsync).toHaveBeenCalledTimes(1);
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
    await showOnce(app);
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
    await showOnce(app);
    const { map, headers } = app.native.mapState;
    expect(JSON.stringify(map!.mapStyle).match(/https?:[^"]+/g)).toEqual(['https://tile.openstreetmap.org/{z}/{x}/{y}.png']);
    expect(headers).toEqual([{ id: 'user-agent', name: 'User-Agent', value: expect.stringMatching(/^Draf\/local /) }]);
  });

  it('shows at once when the setting is on, without a text about OpenStreetMap', async () => {
    const phone = phoneWith(2);
    createSqlRunStore(phone.db).setAlwaysShowsMap(true);
    const app = await launch(phone);
    await app.openActivity();
    expect([isOn(app), app.native.mapState.opened]).toEqual([true, 1]);
    await rendered(app);
    expect([sees(app, en.route.privacy), sees(app, en.route.attribution)]).toEqual([false, true]);
  });

  it.each(['list', 'statistics'])('comes back to the activity from the settings, opened from the %s, with the map when it was turned on', async (from) => {
    const app = await launch(phoneWith(2));
    const open = async () => {
      if (from === 'list') return app.openActivity(1);
      await app.tap(en.statistics.title);
      await app.tap(`${en.statistics.distance}, ${en.statistics.distanceHint}`);
      await app.tap(/^Road running, /);
      await app.fireEvent.press(app.screen.getByRole('radio', { name: en.statistics.units.month }));
      await app.tap(/^December 2026, 2/);
      const rows = app.screen.getAllByRole('button', { name: /^Road running, / });
      await app.fireEvent.press(rows.at(-1)!);
      await app.wait(0);
    };
    await open();
    await app.tap(en.edit.title);
    await app.fireEvent.changeText(app.screen.getByLabelText(en.edit.name), 'Hills');
    await app.tap(en.edit.save);
    const settings = async () => {
      await app.fireEvent.press(app.screen.getByRole('link', { name: en.route.settings }));
      await app.wait(0);
    };
    const title = () => app.screen.queryByRole('header', { name: 'Hills' }) !== null;
    await settings();
    expect([sees(app, en.settings.title), title()]).toEqual([true, false]);
    await app.back();
    expect([title(), isOn(app)]).toEqual([true, false]);
    await settings();
    await app.fireEvent.press(app.screen.getByRole('switch', { name: en.route.show }));
    await app.back();
    expect([title(), isOn(app), app.native.mapState.opened]).toEqual([true, true, 1]);
    // And then to where the activity was opened.
    await app.back();
    if (from === 'statistics') {
      for (let page = 0; page < 3; page++) await app.back();
    }
    expect(app.mode()).toBe('idle');
    await app.tap(en.settings.title);
    await app.back();
    expect(app.mode()).toBe('idle');
  });

  it.each([
    ['a tile that fails', (app: App) => app.report(() => app.native.mapState.log!(TILE_ERROR))],
    ['no answer', (app: App) => app.wait(10_000)],
  ])('keeps the line after %s, and can try again', async (_, fail) => {
    const app = await launch(phoneWith());
    await app.openActivity();
    await showOnce(app);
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
    await showOnce(app);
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
  const words = en.edit;
  const title = (app: App, name: string) => app.screen.queryByRole('header', { name }) !== null;
  const given = (phone: Phone) => defaultName(createSqlRunStore(phone.db).listFinished()[0]!);
  const input = (app: App) => app.screen.getByLabelText(words.name);
  async function change(app: App, name: string) {
    await app.tap(words.title);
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
    await app.fromMenu('Download GPX');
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
      await app.tap(words.title);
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

describe('the description', () => {
  const words = en.edit;
  const field = (app: App) => app.screen.getByLabelText(words.description);
  const stored = (phone: Phone) => createSqlRunStore(phone.db).listFinished()[0]!.description;
  async function change(app: App, text: string) {
    await app.tap(words.title);
    await app.fireEvent.changeText(field(app), text);
    await app.tap(words.save);
  }

  it('is on the page with its lines, in the GPX file and not in the list, and can be taken away', async () => {
    const phone = phoneWith();
    const app = await launch(phone);
    await app.openActivity();
    await change(app, ' Windy.\nWith Kim. ');
    expect([stored(phone), sees(app, 'Windy.\nWith Kim.')]).toEqual(['Windy.\nWith Kim.', true]);
    const texts = app.screen.getAllByText(/ 20\d\d$|^Windy/).map(({ props }) => String(props.children));
    expect(texts.map((text) => text.startsWith('Windy'))).toEqual([false, true]);
    await app.fromMenu('Download GPX');
    const [uri] = app.native.expoSharing.shareAsync.mock.calls.at(-1)!;
    expect(phone.files.get(uri)!.content).toContain('<desc>Windy.\nWith Kim.</desc>');
    await app.back();
    expect(app.screen.queryByText(/Kim/)).toBeNull();
    await app.openActivity();
    await change(app, ' \n ');
    expect([stored(phone), app.screen.queryByText(/Kim/)]).toEqual([null, null]);
  });

  it('counts the characters and takes at most 500', async () => {
    const app = await launch(phoneWith());
    await app.openActivity();
    await app.tap(words.title);
    expect([sees(app, '0 / 500'), field(app).props.maxLength, field(app).props.multiline]).toEqual([true, 500, true]);
    await app.fireEvent.changeText(field(app), 'Windy');
    expect(sees(app, '5 / 500')).toBe(true);
  });

  it('keeps what was typed when it cannot be stored, together with the name and type', async () => {
    const phone = phoneWith();
    const app = await launch(phone);
    await app.openActivity();
    // Only the last thing that is written fails.
    phone.db.execSync("CREATE TRIGGER full BEFORE UPDATE OF distance_m ON runs BEGIN SELECT RAISE(ABORT, 'disk full'); END");
    await app.tap(words.title);
    await app.fireEvent.press(app.screen.getByRole('radio', { name: 'Cycling' }));
    await app.fireEvent.changeText(app.screen.getByLabelText(words.name), 'Hills');
    await app.fireEvent.changeText(field(app), 'Windy');
    await app.tap(words.save);
    expect([sees(app, words.failed), field(app).props.value]).toEqual([true, 'Windy']);
    expect(createSqlRunStore(phone.db).listFinished()[0]).toMatchObject({ type: 'road', name: null, description: null });
    phone.db.execSync('DROP TRIGGER full');
    await app.tap(words.save);
    expect(createSqlRunStore(phone.db).listFinished()[0]).toMatchObject({ type: 'cycling', name: 'Hills', description: 'Windy' });
  });
});

it('has the logo with edit, share and a menu, and nothing else to press for them', async () => {
  const app = await launch(phoneWith());
  await app.openActivity();
  app.screen.getByLabelText('Draf');
  app.screen.getByLabelText('Road running');
  const names = () => app.screen.getAllByRole('button').map(({ props }) => props.accessibilityLabel);
  expect(names().slice(0, 3)).toEqual([en.edit.title, en.share.open, en.activity.more]);
  expect([has(app, en.activity.download), has(app, en.deleteActivity.open)]).toEqual([false, false]);
  await app.tap(en.activity.more);
  expect([has(app, en.activity.download), has(app, en.deleteActivity.open)]).toEqual([true, true]);
  await app.tap(en.activity.closeMenu);
  expect(has(app, en.activity.download)).toBe(false);
});

it('shows the moving time and pace in the list, and dashes when they are not known', async () => {
  const phone = phoneWith();
  const store = createSqlRunStore(phone.db);
  store.createRun(newRun({ id: 'empty', startedAt: T0 - 9 * 3_600_000 }));
  store.finish('empty', T0 - 8 * 3_600_000, { elapsedMs: 60_000, distanceM: 0, pointCount: 0 });
  const app = await launch(phone);
  await app.wait(1);
  expect([sees(app, '5:33'), app.screen.getAllByText('–').length]).toEqual([true, 2]);
  app.button(/, 1\.50 km, moving time 8:20, moving pace 5:33 per kilometre, \w+ \d+ \w+ \d{4} \d\d:\d\d$/);
  app.button(/, 0\.00 km, \w+ \d+ \w+ \d{4} \d\d:\d\d$/);
});

it('ends every text of the list for a screen reader with the date and time, in both languages', () => {
  for (const { list } of [en, nl]) {
    const texts = Object.entries(list).filter(([key]) => key.startsWith('openLabel')).map(([, text]) => text);
    expect(texts).toHaveLength(5);
    for (const text of texts) expect(text).toMatch(/^\{\{name\}\}, \{\{distance\}\}.*, \{\{day\}\} \{\{time\}\}$/);
  }
});

it.each([
  ['en_GB', ['1.50 km', '8:20', '5:33', '/km', 'Wed 23 December 2026, 17:35'], /^Road running, .*, 1\.50 km, moving time 8:20, moving pace 5:33 per kilometre, Wednesday 23 December 2026 17:35$/],
  ['nl_NL', ['1,50 km', '8:20', '5:33', '/km', 'wo 23 december 2026, 17:35'], /^Hardlopen, .*, 1,50 km, beweegtijd 8:20, beweegtempo 5:33 per kilometer, woensdag 23 december 2026 17:35$/],
])('shows the name, the figures and then the date in the list, also for a screen reader (%s)', async (language, texts, label) => {
  const app = await launch({ ...phoneWith(), language });
  await app.wait(1);
  const row = app.button(label);
  expect(app.textsIn(row).slice(1)).toEqual(texts);
});
