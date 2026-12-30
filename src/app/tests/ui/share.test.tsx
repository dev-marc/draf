import type * as ReactNative from 'react-native';
import { ACTIVITY_ICONS } from '../../src/core/activityIcons';
import type { ActivityType } from '../../src/core/activityType';
import { GEAR_ICONS } from '../../src/core/gearIcons';
import { createSqlRunStore } from '../../src/data/sqlRunStore';
import en from '../../src/locales/en.json';
import nl from '../../src/locales/nl.json';
import { fixAt, newRun } from '../support/fixtures';
import { placeList } from '../../src/ui/StylePicker';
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

jest.mock('react-native-svg/lib/commonjs/fabric/NativeSvgViewModule', () => ({ __esModule: true, default: { toDataURL: jest.fn() } }));

const text = en.share;
let requests: string[];

beforeEach(() => {
  jest.useFakeTimers({ now: T0 });
  requests = [];
});
afterEach(async () => {
  await closeApp();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

/** run-1 is the newest: `metres` long. run-2 has no GPS points. */
function phoneWith(metres = 3000, withMap = true, over: object = {}, type: ActivityType = 'road'): Phone {
  const phone: Phone = jest.requireActual('../support/native').newPhone();
  const store = createSqlRunStore(phone.db);
  const at = T0 - 3_600_000;
  store.setAlwaysShowsMap(withMap);
  store.createRun(newRun({ id: 'run-1', type, startedAt: at }));
  for (let i = 0; i * 3 <= metres; i++) store.appendFix('run-1', 0, { ...fixAt(0, i * 3), ...over, t: at + i * 1000 });
  store.finish('run-1', at + metres * 400, { elapsedMs: metres * 400, distanceM: metres, pointCount: metres / 3 + 1 });
  store.createRun(newRun({ id: 'run-2', startedAt: at - 3_600_000 }));
  store.finish('run-2', at - 3_000_000, { elapsedMs: 60_000, distanceM: 0, pointCount: 0 });
  return phone;
}

async function start(phone: Phone) {
  const app = await launch(phone, { fetch: jest.fn(async (url: string) => { requests.push(url); throw new TypeError('Network request failed'); }) });
  const RN: typeof ReactNative = require('react-native');
  const screen = () => app.screen;
  return Object.assign(app, {
    RN,
    change: async (name: string) => { await app.fireEvent.press(screen().getByRole('switch', { name })); },
    /** The switches that are on. */
    labels: () => screen().getAllByRole('switch').filter(({ props }) => props.accessibilityState.checked).map(({ props }) => String(props.accessibilityLabel)),
    isOff: (name: string) => screen().getByRole('button', { name }).props.accessibilityState.disabled === true,
    sees: (words: string | RegExp) => screen().queryByText(words) !== null,
    has: (name: string) => screen().queryByRole('button', { name }) !== null,
    label: (name: string) => screen().queryByLabelText(name) !== null,
    open: async () => {
      await app.openActivity();
      await app.tap(text.open);
    },
    choose: async (metres: string) => {
      await app.fireEvent.press(screen().getByRole('radio', { name: `${metres} metres` }));
    },
  });
}

const north = ([lat]: [number, number]) => (lat + 45) * 111195;

it('opens the image view with one tap, without a menu, and goes back to the activity', async () => {
  const app = await start(phoneWith());
  await app.openActivity();
  expect(app.button(text.open).props.accessibilityState).toMatchObject({ disabled: false });
  await app.tap(text.open);
  expect([app.sees(en.image.title), app.has(en.activity.closeMenu), app.has(text.send)]).toEqual([true, false, true]);
  await app.back();
  expect([app.mode(), app.has(text.open), app.sees(en.image.title)]).toEqual(['activity', true, false]);
});

it('has a small share icon in front of an image on the button', async () => {
  const app = await start(phoneWith());
  await app.openActivity();
  const paths = (node: unknown): string[] => {
    const { props, children } = node as { props: { d?: string }; children: unknown[] };
    return [...(props.d ? [props.d] : []), ...children.filter((child) => typeof child === 'object').flatMap(paths)];
  };
  // The last one is drawn on top.
  expect(paths(app.button(text.open))).toEqual([expect.stringMatching(/^M4 5h16v14H4z/), expect.stringMatching(/^M15\.5 5a2\.5/)]);
});

it('hides the ends at first, and warns when that is off; the next time it is on again', async () => {
  const app = await start(phoneWith(3000, false));
  await app.open();
  expect(app.screen.getByRole('radio', { name: '400 metres' }).props.accessibilityState).toMatchObject({ checked: true });
  expect(app.sees(text.untrimmed)).toBe(false);
  await app.change(text.trim);
  expect([app.sees(text.untrimmed), app.screen.queryAllByRole('radio').length]).toEqual([true, 0]);
  await app.back();
  await app.tap(text.open);
  expect([app.sees(text.untrimmed), app.labels().includes(text.trim)]).toEqual([false, true]);
});

it('hides the same part the next time, so that two images do not show more than one', async () => {
  const phone = phoneWith(3000, false);
  const app = await start(phone);
  await app.open();
  const extra = createSqlRunStore(phone.db).trimExtra('run-1');
  expect(extra).toEqual({ start: expect.any(Number), finish: expect.any(Number) });
  await app.back();
  await app.tap(text.open);
  expect(createSqlRunStore(phone.db).trimExtra('run-1')).toEqual(extra);
});

it('hides the most when the extra part cannot be stored', async () => {
  const phone = phoneWith(1770, false);
  const app = await start(phone);
  phone.db.execSync("CREATE TRIGGER full BEFORE INSERT ON trim_extras BEGIN SELECT RAISE(ABORT, 'disk full'); END");
  await app.open();
  expect(app.sees(text.tooShort)).toBe(false);
  // The most is 900 metres at each end, so nothing is left. With less at either end, 70 metres would still be visible.
  await app.choose('800');
  expect(app.sees(text.tooShort)).toBe(true);
});

it('cannot share an activity without GPS points', async () => {
  const app = await start(phoneWith());
  await app.openActivity(1);
  expect(app.has(en.edit.title)).toBe(true);
  expect(app.isOff(text.open)).toBe(true);
  await app.tap(text.open);
  expect(app.sees(en.image.title)).toBe(false);
});

it('keeps the map that is shown once after the image view', async () => {
  const app = await start(phoneWith(3000, false));
  await app.openActivity();
  await app.tap(en.route.once);
  await app.tap(text.open);
  await app.back();
  expect([app.has(text.open), app.has(en.route.once)]).toEqual([true, false]);
});

it('contacts no server', async () => {
  const app = await start(phoneWith());
  await app.open();
  await app.back();
  await app.appState('background');
  await app.appState('active');
  await app.wait(1000);
  expect(requests).toEqual([]);
});

describe('what is shared', () => {
  const parts = text.parts;
  const FIRST = [text.trim, parts.date, parts.name, parts.distance, parts.moving];
  const isOn = (app: Awaited<ReturnType<typeof start>>, name: string) =>
    app.screen.getByRole('switch', { name }).props.accessibilityState as { checked: boolean; disabled: boolean };

  it('has all switches in the agreed order, with those that are on at first', async () => {
    const app = await start(phoneWith(3000, false));
    await app.open();
    expect(app.labels()).toEqual(FIRST);
    expect(app.screen.getAllByRole('switch').map((item) => item.props.accessibilityLabel)).toEqual([
      text.trim, parts.date, parts.name, parts.map, parts.distance, parts.moving, parts.time, parts.elevation, parts.total,
    ]);
  });

  it('is the same the next time, except the map and the hidden ends', async () => {
    const phone = phoneWith(3000, false);
    let app = await start(phone);
    await app.open();
    for (const part of [parts.map, parts.name, parts.date, parts.distance, parts.elevation, text.trim]) await app.change(part);
    app = await start(phone);
    await app.open();
    expect(app.labels()).toEqual([text.trim, parts.moving, parts.elevation]);
  });

  it('has nothing about elevation for a run without altitude data, and keeps the choice for other runs', async () => {
    const phone = phoneWith(3000, false, { alt: null, mslAlt: null });
    const store = createSqlRunStore(phone.db);
    for (const part of ['elevation', 'total'] as const) store.setSharesPart(part, true);
    const app = await start(phone);
    await app.open();
    expect(app.labels()).toEqual([...FIRST, parts.total]);
      expect(app.screen.queryByRole('switch', { name: parts.elevation })).toBeNull();
    await app.change(parts.total);
    expect([store.sharesPart('elevation'), store.sharesPart('total')]).toEqual([true, false]);
  });

  it('shares the distance when only elevation was chosen, for a run without altitude data', async () => {
    const phone = phoneWith(3000, false, { alt: null, mslAlt: null });
    const store = createSqlRunStore(phone.db);
    store.setSharesPart('elevation', true);
    for (const part of ['distance', 'moving'] as const) store.setSharesPart(part, false);
    const app = await start(phone);
    await app.open();
    expect(app.labels()).toEqual([FIRST[0], parts.date, parts.name, parts.distance]);
      expect(isOn(app, parts.distance)).toMatchObject({ checked: true, disabled: true });
    expect([store.sharesPart('elevation'), store.sharesPart('distance')]).toEqual([true, false]);
  });

  it('always has one figure left, and says why', async () => {
    const app = await start(phoneWith(3000, false));
    await app.open();
    await app.change(parts.distance);
    expect([isOn(app, parts.moving), app.screen.queryAllByText(text.last).length]).toEqual([{ checked: true, disabled: true }, 1]);
    await app.change(parts.moving);
    expect(isOn(app, parts.moving).checked).toBe(true);
    await app.change(parts.total);
    expect([isOn(app, parts.moving).disabled, app.sees(text.last)]).toEqual([false, false]);
  });

  it('can still be chosen when the choice cannot be stored', async () => {
    const phone = phoneWith(3000, false);
    const app = await start(phone);
    phone.db.execSync("CREATE TRIGGER full BEFORE INSERT ON settings BEGIN SELECT RAISE(ABORT, 'disk full'); END");
    await app.open();
    await app.change(parts.name);
    expect(app.labels()).not.toContain(parts.name);
  });
});

describe('the image', () => {
  const words = en.image;
  type Node = { type?: unknown; props: Record<string, unknown>; children: unknown[] };

  async function making(phone = phoneWith()) {
    const app = await start(phone);
    const { toDataURL } = (require('react-native-svg/lib/commonjs/fabric/NativeSvgViewModule') as { default: { toDataURL: jest.Mock } }).default;
    /** What the phone would draw. */
    let drawn: Node[] = [];
    const nodes = (): Node[] => {
      const all: Node[] = [];
      const collect = (node: Node) => {
        all.push(node);
        node.children.forEach((child) => typeof child === 'object' && child && collect(child as Node));
      };
      let root = [words.title, nl.image.title].flatMap((title) => app.screen.queryAllByText(title))[0] as unknown as Node & { parent: Node | null };
      while (root.parent) root = root.parent as typeof root;
      collect(root);
      return all;
    };
    toDataURL.mockImplementation((_: unknown, _size: object, done: (base64: string) => void) => {
      drawn = nodes().filter(({ type }) => String(type).startsWith('RNSVG'));
      done('UE5H');
    });
    const { shareAsync } = app.native.expoSharing;
    const drawingLoads = async () => {
      const image = nodes().find(({ type }) => type === 'RNSVGImage');
      if (image) await app.report(() => (image.props.onLoad as (event: object) => void)({ nativeEvent: {} }));
      await app.wait(100);
    };
    return Object.assign(app, {
      phone,
      toDataURL, shareAsync, nodes,
      /** Texts of the image, and the lines of the route. */
      drawn: () => ({
        texts: drawn.filter(({ type }) => type === 'RNSVGTSpan').map(({ props }) => props.content).filter(Boolean),
        paths: drawn.filter(({ type }) => type === 'RNSVGPath').map(({ props }) => String(props.d)),
        yOf: (word: string) => {
          const text = drawn.find(({ type, children }) => type === 'RNSVGText'
            && children.some((child) => typeof child === 'object' && (child as unknown as Node).props.content === word));
          return Number([(text!.children.find((child) => typeof child === 'object') as unknown as Node).props.y, text!.props.y].flat().find((y) => y !== undefined));
        },
        /** What is above the map makes it lower. */
        mapHeight: Math.max(...drawn.filter(({ type, props }) => type === 'RNSVGRect' && Number(props.width) === 1080 && Number(props.height) < 1350)
          .map(({ props }) => Number(props.height))),
        /** Of the lines with many points: their colours, from the lowest to the highest. */
        strokes: drawn.filter(({ type, props }) => type === 'RNSVGPath' && /^[ML\d\s.,-]{100,}$/.test(String(props.d)))
          .map(({ props }) => ((props.stroke as { payload: number }).payload >>> 0).toString(16)),
        /** The black parts over what sticks out of the space of the route. */
        covers: drawn.filter(({ type, props }) => type === 'RNSVGRect' && Number(props.width) === 1080 && Number(props.height) < 1350
          && ((props.fill as { payload: number }).payload >>> 0).toString(16) === 'ff0b0b0c').length,
        /** Of each text: its colour and size. */
        styles: drawn.filter(({ type }) => type === 'RNSVGText').map((node) => {
          const span = node.children.find((child) => typeof child === 'object') as unknown as Node;
          const { fill, font } = node.props as { fill: { payload: number }; font: { fontSize: unknown } };
          return [span.props.content, (fill.payload >>> 0).toString(16), Number(font.fontSize)] as const;
        }),
      }),
      pictures: () => app.native.mapState.pictures,
      /** The app waits a moment for the next change. */
      settle: () => app.wait(400),
      isOld: () => app.isOff(text.send),
      /** The map library is ready, and then the drawing has it. */
      mapArrives: async (uri = 'file:///data/user/0/run.draf.app/cache/BitmapUtils1.png') => {
        phone.files.set(uri, { content: 'map', lastModified: Date.now() });
        await app.report(() => app.native.mapState.pictures.at(-1)!.finish(uri));
        await drawingLoads();
      },
      drawingLoads,
      layout: async () => {
        const view = nodes().find(({ props }) => typeof props.onLayout === 'function' && props.importantForAccessibility === 'no-hide-descendants')!;
        await app.report(() => (view.props.onLayout as (event: object) => void)({ nativeEvent: {} }));
        await app.wait(100);
      },
      files: () => [...phone.files.keys()],
    });
  }

  it('is made on the phone, shows only what is shared, and opens the share menu only with the button', async () => {
    const app = await making();
    await app.open();
    expect([app.sees(words.title), app.sees(words.making), app.isOff(text.send)]).toEqual([true, true, true]);
    const [picture] = app.pictures();
    // Three kilometres north from 45 degrees south. The middle of the shared part is within 50 m of the middle of the route.
    expect(Math.abs(north([picture!.center[1], 0]) - 1500)).toBeLessThan(51);
    expect(picture!.width * app.RN.PixelRatio.get()).toBeGreaterThanOrEqual(1080);
    await app.mapArrives();

    // The test renderer has no handles of native views.
    expect(app.toDataURL.mock.calls[0]).toMatchObject([null, { width: 1080, height: 1350 }, expect.any(Function)]);
    const { texts, paths } = app.drawn();
    expect(texts).toEqual([en.route.attribution, 'ESCAPE RUN', '23 December 2026', 'DISTANCE', '3.00', 'KM', 'MOVING TIME', '16:40', 'MOVING PACE', '5:33', '/KM', 'DRAF', words.slogan, 'draf.run']);
    const ys = paths[0]!.match(/-?[\d.]+/g)!.map(Number).filter((_, i) => i % 2 === 1);
    // From the bottom to the top of the shared part. What is hidden is not in it.
    expect([Math.max(...ys), Math.min(...ys)]).toEqual([844, 90]);

    await app.wait(5000);
    expect(app.shareAsync).not.toHaveBeenCalled();
    await app.tap(text.send);
    expect(app.shareAsync.mock.calls).toEqual([[expect.stringMatching(/\/share\/draf-[0-9a-f]{8}\.png$/), { mimeType: 'image/png', dialogTitle: words.dialog }]]);
    expect([app.label(words.alt), app.files().some((uri) => uri.includes('BitmapUtils'))]).toEqual([true, false]);
    // The map is only kept for the next image, and what was shared stays for the app that reads it.
    const kept = () => app.files().filter((uri) => uri.includes('/share/')).map((uri) => uri.replace(/^.*\/share\/(\w+)-.*$/, '$1')).sort();
    expect(kept()).toEqual(['draf', 'map']);
    await app.tap(text.send);
    expect(app.shareAsync).toHaveBeenCalledTimes(2);
    await app.back();
    expect(kept()).toEqual(['draf']);
    expect(requests).toEqual([]);
    expect(app.native.mapState.listening).toBe(0);
  });

  it('has the shape and only what is on, without a map', async () => {
    const app = await making(phoneWith(3000, false));
    await app.open();
    const { parts } = text;
    for (const part of [parts.name, parts.distance, parts.total, parts.moving, parts.time, parts.elevation]) await app.change(part);
    await app.settle();
    await app.layout();
    expect([app.pictures(), app.native.mapState.loaded]).toEqual([[], false]);
    const { texts, paths } = app.drawn();
    expect(texts).toEqual(['23 December 2026, 17:35', 'ELEVATION GAIN', '0', 'M', 'TOTAL TIME', '20:00', 'AVERAGE PACE', '6:40', '/KM', 'DRAF', words.slogan, 'draf.run']);
    expect(paths.length).toBeGreaterThan(0);
    expect([app.label(words.alt), app.shareAsync.mock.calls.length]).toEqual([true, 0]);
  });

  it('has the gear with its icon below the strip, until it is turned off', async () => {
    const phone = phoneWith(3000, false);
    const store = createSqlRunStore(phone.db);
    const gear = store.saveGear({ id: 'g', kind: 'racebike', name: 'Flash', startKm: 3200 }, T0);
    store.editRun('run-1', { type: 'road', name: null, description: 'Windy.', labels: [], gear }, null, T0);
    const app = await making(phone);
    await app.open();
    await app.layout();
    const { texts, paths } = app.drawn();
    expect(texts.indexOf('Flash')).toBe(texts.indexOf('Windy.') - 1);
    expect([paths.includes(GEAR_ICONS.racebike), texts.some((word) => /200/.test(String(word)))]).toEqual([true, false]);
    await app.change(text.parts.gear);
    await app.settle();
    await app.layout();
    expect([app.drawn().texts.includes('Flash'), app.drawn().paths.includes(GEAR_ICONS.racebike), app.drawn().texts.includes('Windy.')]).toEqual([false, false, true]);
  });

  it('has hidden gear too, by its kind without a name, and cuts a name that is too wide', async () => {
    const withGear = (name: string | null) => {
      const phone = phoneWith(3000, false);
      const store = createSqlRunStore(phone.db);
      const gear = store.saveGear({ id: 'g', kind: 'racebike', name, startKm: 0 }, T0);
      store.editRun('run-1', { type: 'road', name: null, description: null, labels: [], gear }, null, T0);
      store.setGearHidden('g', true, T0 + 1);
      return phone;
    };
    const texts = async (name: string | null) => {
      const app = await making(withGear(name));
      await app.open();
      await app.layout();
      const drawn = app.drawn().texts as string[];
      await closeApp();
      return drawn;
    };
    expect(await texts(null)).toContain('Road bike');
    const cut = (await texts('🐴'.repeat(30))).find((word) => word.startsWith('🐴'))!;
    expect([cut.endsWith('…'), [...cut].length < 30]).toEqual([true, true]);
  });

  it('has at most four lines of the description, and none when it is off or not there', async () => {
    const described = (description: string | null) => {
      const phone = phoneWith(3000, false);
      createSqlRunStore(phone.db).editRun('run-1', { type: 'road', name: null, description, labels: [], gear: null }, null, T0);
      return phone;
    };
    const between = (app: Awaited<ReturnType<typeof making>>) => app.drawn().texts.slice(1, app.drawn().texts.indexOf('DISTANCE')).filter((word) => !/2026/.test(String(word)));
    const app = await making(described(`Windy.\nWith Kim. ${'And so on. '.repeat(40)}`));
    await app.open();
    await app.layout();
    expect(between(app)).toHaveLength(4);
    expect(between(app)[0]).toMatch(/^Windy\. With Kim\. And so on\./);
    expect(between(app)[3]).toMatch(/…$/);
    await app.change(text.parts.description);
    await app.settle();
    await app.layout();
    expect(between(app)).toEqual([]);
    // The choice is remembered, also through an activity without a description.
    const none = await making(described(null));
    await none.open();
      expect(none.screen.queryByRole('switch', { name: text.parts.description })).toBeNull();
    expect(createSqlRunStore(app.phone.db).sharesPart('description')).toBe(false);
  });

  it('has the labels between the name and the description, and nothing of them when they are off or not there', async () => {
    const labelled = (labels: string[]) => {
      const phone = phoneWith(3000, false);
      createSqlRunStore(phone.db).editRun('run-1', { type: 'road', name: 'Hills', description: 'Windy', labels, gear: null }, null, T0, labels);
      return phone;
    };
    const app = await making(labelled(['draf:race', 'Long run']));
    await app.open();
    await app.layout();
    expect(app.drawn().texts.slice(0, 5)).toEqual(['HILLS', '23 December 2026', 'Race', 'Long run', 'Windy']);
    const height = app.drawn().mapHeight;
    await app.change(text.parts.labels);
    await app.settle();
    await app.layout();
    expect(app.drawn().texts.slice(0, 3)).toEqual(['HILLS', '23 December 2026', 'Windy']);
    // Room for a row of labels, only when they are there.
    expect(app.drawn().mapHeight - height).toBeGreaterThanOrEqual(48);
    expect(createSqlRunStore(app.phone.db).sharesPart('labels')).toBe(false);
    const none = await making(labelled([]));
    await none.open();
    expect(none.screen.queryByRole('switch', { name: text.parts.labels })).toBeNull();
  });

  it('has the labels beside the gear on one line, and in its place when the gear is off', async () => {
    const phone = phoneWith(3000, false);
    const store = createSqlRunStore(phone.db);
    const gear = store.saveGear({ id: 'g', kind: 'racebike', name: 'Flash', startKm: 0 }, T0);
    store.editRun('run-1', { type: 'road', name: 'Hills', description: 'Windy', labels: ['draf:race'], gear }, null, T0);
    const app = await making(phone);
    await app.open();
    await app.layout();
    expect(app.drawn().texts.slice(0, 5)).toEqual(['HILLS', '23 December 2026', 'Flash', 'Race', 'Windy']);
    const [flash, race, windy] = ['Flash', 'Race', 'Windy'].map(app.drawn().yOf) as [number, number, number];
    expect([Math.abs(race - flash) < 5, windy - race >= 48]).toEqual([true, true]);
    await app.change(text.parts.gear);
    await app.settle();
    await app.layout();
    expect([race - app.drawn().yOf('Race'), windy - app.drawn().yOf('Windy')]).toEqual([0, 0]);
    await app.change(text.parts.labels);
    await app.settle();
    await app.layout();
    expect(windy - app.drawn().yOf('Windy')).toBe(68);
  });

  it('has only white text besides the name, the logo and the credit, and all figures in the same size', async () => {
    const app = await making();
    await app.open();
    for (const part of [text.parts.total, text.parts.elevation]) await app.change(part);
    await app.settle();
    await app.mapArrives();
    const { styles } = app.drawn();
    expect(styles.filter(([, color]) => color !== 'ffffffff').map(([word]) => word)).toEqual([en.route.attribution, 'ESCAPE RUN', 'DRAF']);
    const sizes = ['3.00', '16:40', '5:33', '0', '20:00', '6:40'].map((value) => styles.find(([word]) => word === value)?.[2]);
    expect(sizes).toEqual(Array(6).fill(64));
  });

  it.each([[[], ['23 December 2026']], [['date'], []], [['date', 'time'], ['17:35']], [['time'], ['23 December 2026, 17:35']]] as const)(
    'has the date and the time of day only when they are on: after changing %j', async (changes, expected) => {
      const app = await making(phoneWith(3000, false));
      await app.open();
      for (const part of changes) await app.change(text.parts[part]);
      await app.settle();
      await app.layout();
      expect(app.drawn().texts.filter((word) => /2026|:35$/.test(String(word)))).toEqual(expected);
    },
  );

  it.each(['mountainbiking', 'walking', 'other'] as const)('always has the icon, also when the name and date are off: %s', async (type) => {
    const app = await making(phoneWith(3000, false, {}, type));
    await app.open();
    await app.change(text.parts.date);
    await app.change(text.parts.name);
    await app.settle();
    await app.layout();
    const { texts, paths } = app.drawn();
    // The list behind the page has the other one: an activity without points, which is road running.
    expect(paths.filter((path) => Object.values(ACTIVITY_ICONS).includes(path)).sort())
      .toEqual([ACTIVITY_ICONS[type], ACTIVITY_ICONS[type], ACTIVITY_ICONS.road].sort());
    expect(texts.slice(-6, -3)).toEqual(type === 'walking' ? ['MOVING PACE', '5:33', '/KM'] : ['MOVING SPEED', '10.8', 'KM/H']);
    expect(texts).not.toContain('23 December 2026');
  });

  it('cuts off a long name, so that it stays within the image', async () => {
    const phone = phoneWith(3000, false);
    const name = 'W'.repeat(60);
    createSqlRunStore(phone.db).editRun('run-1', { type: 'road', name, description: null, labels: [], gear: null }, null, T0);
    const app = await making(phone);
    await app.open();
    await app.layout();
    const [shown] = app.drawn().texts as string[];
    expect(shown).toMatch(/^W{20,25}…$/);
  });

  it('follows a change by itself, and the old image cannot be shared from that moment', async () => {
    const app = await making(phoneWith(3000, false));
    await app.open();
    await app.layout();
    expect([app.isOld(), app.sees(words.making)]).toEqual([false, false]);
    const first = app.files().find((uri) => uri.includes('/draf-'))!;
    await app.change(text.parts.name);
    expect([app.isOld(), app.sees(words.making), app.label(words.alt)]).toEqual([true, true, false]);
    await app.tap(text.send);
    expect(app.shareAsync).not.toHaveBeenCalled();
    await app.settle();
    await app.layout();
    expect([app.isOld(), app.label(words.alt), app.drawn().texts.includes('ESCAPE RUN')]).toEqual([false, true, false]);
    // The first one was never shared, so nothing needs it.
    expect(app.files()).not.toContain(first);
    await app.tap(text.send);
    expect(app.shareAsync.mock.calls[0]![0]).not.toBe(first);
  });

  it('makes one image after several changes in a row, with the last choices', async () => {
    const app = await making(phoneWith(3000, false));
    await app.open();
    await app.layout();
    expect(app.toDataURL).toHaveBeenCalledTimes(1);
    for (const part of [text.parts.name, text.parts.date, text.parts.name]) {
      await app.change(part);
      await app.wait(300);
    }
    await app.settle();
    await app.layout();
    expect(app.toDataURL).toHaveBeenCalledTimes(2);
    expect([app.drawn().texts.includes('ESCAPE RUN'), app.drawn().texts.includes('23 December 2026'), app.isOld()]).toEqual([true, false, false]);
  });

  it('asks for one map after several changes in a row, of the part that the runner chose last', async () => {
    const app = await making();
    await app.open();
    await app.mapArrives();
    for (const metres of ['600', '800', '1,000']) {
      await app.choose(metres);
      await app.wait(100);
    }
    expect(app.pictures()).toHaveLength(1);
    await app.settle();
    // Less of the route, so the map is closer. This is what hides more of the ends.
    expect(app.pictures()).toHaveLength(2);
    expect(app.pictures()[1]!.zoom).toBeGreaterThan(app.pictures()[0]!.zoom);
  });

  it('asks for a new map after another one failed, when the runner chooses another part', async () => {
    const app = await making();
    await app.open();
    await app.wait(30_000);
    expect([app.sees(words.mapFailed), app.pictures().length]).toEqual([true, 1]);
    await app.choose('1,000');
    await app.settle();
    expect([app.sees(words.mapFailed), app.pictures().length]).toEqual([false, 2]);
    await app.mapArrives('file:///data/user/0/run.draf.app/cache/BitmapUtils2.png');
    expect(app.isOld()).toBe(false);
  });

  it('can be tried again when it cannot be stored', async () => {
    const app = await making(phoneWith(3000, false));
    await app.open();
    const full = Promise.reject(new Error('disk full'));
    full.catch(() => {});
    app.phone.writing = full as never;
    await app.layout();
    expect([app.sees(words.failed), app.isOld()]).toEqual([true, true]);
    app.phone.writing = undefined as never;
    await app.tap(words.retry);
    await app.layout();
    expect([app.sees(words.failed), app.isOld()]).toEqual([false, false]);
  });

  it('is faded while a new one is made', async () => {
    const app = await making(phoneWith(3000, false));
    await app.open();
    await app.layout();
    const opacity = () => app.RN.StyleSheet.flatten(app.nodes().find(({ type, props }) =>
      type === 'Image' && String((props.source as { uri?: string })?.uri).includes('/share/draf-'))!.props.style as object as { opacity?: number })?.opacity ?? 1;
    expect(opacity()).toBe(1);
    await app.change(text.parts.name);
    expect(opacity()).toBeLessThan(0.5);
  });

  it('never offers an image that is ready after the next change', async () => {
    const app = await making(phoneWith(3000, false));
    await app.open();
    let written = () => {};
    app.phone.writing = new Promise((resolve) => { written = resolve; });
    await app.layout();
    await app.change(text.parts.name);
    app.phone.writing = undefined as never;
    await app.report(written);
    expect([app.isOld(), app.files().some((uri) => uri.includes('/draf-'))]).toEqual([true, false]);
    await app.settle();
    await app.layout();
    expect([app.isOld(), app.drawn().texts.includes('ESCAPE RUN')]).toEqual([false, false]);
  });

  it('asks for the map again only when another part of it is needed', async () => {
    const app = await making();
    await app.open();
    // Not even when the map was still on its way.
    await app.change(text.parts.name);
    await app.settle();
    expect(app.pictures()).toHaveLength(1);
    await app.mapArrives();
    expect(app.isOld()).toBe(false);
    for (const part of [text.parts.name, text.parts.date]) {
      await app.change(part);
      await app.settle();
      await app.drawingLoads();
      expect([app.pictures().length, app.isOld()]).toEqual([1, false]);
    }
    await app.change(text.trim);
    await app.settle();
    // Three instead of about two kilometres on the same map.
    expect(app.pictures()).toHaveLength(2);
    expect(app.pictures()[0]!.zoom).toBeGreaterThan(app.pictures()[1]!.zoom);
    await app.mapArrives();
    expect(app.isOld()).toBe(false);
  });

  it('reads the map from another address for every image, because the library does not report one that it has in memory', async () => {
    const app = await making();
    await app.open();
    await app.mapArrives();
    const hrefs = () => (app.screen.toJSON(), app.nodes().filter(({ type }) => type === 'RNSVGImage').map(({ props }) => (props.src as { uri: string }).uri));
    const seen: string[] = [];
    for (const part of [text.parts.name, text.parts.date]) {
      await app.change(part);
      await app.settle();
      seen.push(...hrefs());
      await app.drawingLoads();
    }
    expect(seen).toHaveLength(2);
    expect(new Set(seen).size).toBe(2);
    expect(new Set(seen.map((uri) => uri.split('?')[0])).size).toBe(1);
  });

  it('is drawn outside the part that scrolls, because Android may not draw what is out of sight', async () => {
    const app = await making(phoneWith(3000, false));
    await app.open();
    const inScroll = (node: Node, inside = false): boolean[] => [
      ...(typeof node.props.onLayout === 'function' && node.props.importantForAccessibility === 'no-hide-descendants' ? [inside] : []),
      ...node.children.flatMap((child) => (typeof child === 'object' ? inScroll(child as Node, inside || node.type === 'RCTScrollView') : [])),
    ];
    expect(app.nodes().some(({ type }) => type === 'RCTScrollView')).toBe(true);
    expect(inScroll(app.nodes()[0]!)).toEqual([false]);
  });

  it('can be made without the map after the map failed, in the same view', async () => {
    const app = await making();
    await app.open();
    await app.wait(30_000);
    expect([app.sees(words.mapFailed), app.isOld()]).toEqual([true, true]);
    await app.change(text.parts.map);
    expect(app.sees(words.mapFailed)).toBe(false);
    await app.settle();
    await app.layout();
    expect([app.isOld(), app.pictures().length]).toEqual([false, 1]);
  });

  it('keeps the map, and an image that was shared just now, when the page was open for hours', async () => {
    const app = await making();
    await app.open();
    await app.mapArrives();
    const map = app.files().find((uri) => uri.includes('/map-'))!;
    await app.wait(2 * 3_600_000);
    await app.tap(text.send);
    const uri = app.shareAsync.mock.calls[0]![0] as string;
    for (const part of [text.parts.name, text.parts.date]) {
      await app.change(part);
      await app.settle();
      await app.drawingLoads();
      expect([app.isOld(), app.files().includes(map), app.files().includes(uri)]).toEqual([false, true, true]);
    }
    // An hour after sharing, no app needs it.
    await app.wait(3_600_001);
    await app.change(text.parts.name);
    await app.settle();
    await app.drawingLoads();
    expect([app.files().includes(map), app.files().includes(uri)]).toEqual([true, false]);
  });

  it('is not made after going back, and leaves no files', async () => {
    const app = await making();
    await app.open();
    await app.back();
    expect([app.mode(), app.sees(words.title)]).toEqual(['activity', false]);
    app.phone.files.set('file:///x.png', { content: 'map', lastModified: Date.now() });
    await app.report(() => app.pictures()[0]!.finish('file:///x.png'));
    await app.tap(text.open);
    let written = () => {};
    app.phone.writing = new Promise((resolve) => { written = resolve; });
    await app.mapArrives();
    await app.back();
    await app.report(written);
    await app.wait(100);
    expect([app.files(), app.shareAsync.mock.calls.length]).toEqual([[], 0]);
  });

  it('is there after coming back to Draf, however long that took', async () => {
    const app = await making();
    await app.open();
    await app.appState('background');
    const uri = 'file:///data/user/0/run.draf.app/cache/BitmapUtils1.png';
    app.phone.files.set(uri, { content: 'map', lastModified: Date.now() });
    await app.report(() => app.pictures()[0]!.finish(uri));
    // Android draws nothing now.
    await app.wait(60_000);
    await app.appState('active');
    expect([app.sees(words.failed), app.sees(words.making)]).toEqual([false, true]);
    await app.drawingLoads();
    expect([app.label(words.alt), app.shareAsync.mock.calls.length]).toEqual([true, 0]);
  });

  it('starts again once when the map failed while Draf was not visible', async () => {
    const app = await making();
    await app.open();
    await app.appState('background');
    await app.wait(30_000);
    expect(app.pictures()).toHaveLength(1);
    await app.appState('active');
    expect([app.pictures().length, app.sees(words.mapFailed)]).toEqual([2, false]);
    await app.wait(30_000);
    expect([app.pictures().length, app.sees(words.mapFailed)]).toEqual([2, true]);
    // A failure that the runner has seen stays.
    await app.appState('background');
    await app.appState('active');
    expect([app.pictures().length, app.sees(words.mapFailed)]).toEqual([2, true]);
  });

  it.each([
    ['a tile fails', async (app: Awaited<ReturnType<typeof making>>) => app.report(() => app.native.mapState.log!({ level: 'error', tag: 'Mbgl', message: 'Failed to load tile 1/2/3' }))],
    ['the map does not answer', async (app: Awaited<ReturnType<typeof making>>) => app.wait(30_000)],
  ])('is not made without its map when %s, and can be tried again', async (_, fail) => {
    const app = await making();
    await app.open();
    await fail(app);
    expect([app.sees(words.mapFailed), app.shareAsync.mock.calls.length]).toEqual([true, 0]);
    await app.tap(words.retry);
    expect(app.sees(words.mapFailed)).toBe(false);
    await app.mapArrives();
    expect(!app.isOld()).toBe(true);
  });

  it('has figures and no map when the route is too short to hide its ends', async () => {
    const app = await making(phoneWith(600));
    await app.open();
    await app.layout();
    expect(app.pictures()).toEqual([]);
    expect(app.sees(text.tooShort)).toBe(true);
    expect(app.drawn().texts).toEqual(['ESCAPE RUN', '23 December 2026', 'DISTANCE', '0.60', 'KM', 'MOVING TIME', '3:20', 'MOVING PACE', '5:33', '/KM', 'DRAF', words.slogan, 'draf.run']);
    expect(!app.isOld()).toBe(true);
  });

  it('says so when the image cannot be drawn, or the menu does not open', async () => {
    const app = await making();
    await app.open();
    app.toDataURL.mockImplementationOnce(() => {});
    await app.mapArrives();
    await app.wait(10_000);
    expect(app.sees(words.failed)).toBe(true);
    app.shareAsync.mockRejectedValueOnce(new Error('no menu'));
    await app.tap(words.retry);
    await app.mapArrives();
    await app.tap(text.send);
    expect([app.sees(words.shareFailed), !app.isOld()]).toEqual([true, true]);
  });

  describe('its style', () => {
    const { styles } = words;
    type App = Awaited<ReturnType<typeof making>>;
    const label = (style: keyof typeof styles) => words.styleLabel.replace('{{name}}', styles[style]);
    const options = (app: App) => app.screen.queryAllByRole('radio').filter(({ props }) => Object.values(styles).includes(props.accessibilityLabel));
    const pick = async (app: App, from: keyof typeof styles, to: keyof typeof styles) => {
      await app.tap(label(from));
      await app.fireEvent.press(app.screen.getByRole('radio', { name: styles[to] }));
      await app.settle();
    };
    const inStyle = async (style: keyof typeof styles, phone = phoneWith(3000, false)) => {
      createSqlRunStore(phone.db).setImageStyle(style);
      const app = await making(phone);
      await app.open();
      return app;
    };
    const ALL = ['map', 'poster', 'raceNumber', 'echo'] as const;
    /** The line of the route and those of the rings: the only paths of straight lines with many points. */
    const routes = (app: App) => app.drawn().paths.filter((d) => /^[ML\d\s.,-]+$/.test(d)).map((d) => d.match(/-?[\d.]+/g)!.map(Number)).filter((numbers) => numbers.length > 40)
      .map((numbers) => ({ count: numbers.length / 2, ys: numbers.filter((_, i) => i % 2 === 1) }));

    it('is chosen in a list that says which one is on, and that closes without a choice', async () => {
      const app = await making(phoneWith(3000, false));
      await app.open();
      expect([app.has(label('map')), options(app).length]).toEqual([true, 0]);
      await app.tap(label('map'));
      expect(options(app).map(({ props }) => [props.accessibilityLabel, props.accessibilityState.checked]))
        .toEqual([['Map', true], ['Poster', false], ['Race number', false], ['Echo', false]]);
      const isExpanded = () => app.screen.getByRole('button', { name: label('map'), includeHiddenElements: true }).props.accessibilityState.expanded;
      expect(isExpanded()).toBe(true);
      await app.tap(words.closeStyles);
      expect(isExpanded()).toBe(false);
      expect([app.has(label('map')), options(app).length, app.sees(words.title)]).toEqual([true, 0, true]);
      // The back button of Android.
      await app.tap(label('map'));
      await app.fireEvent(app.screen.getByRole('radio', { name: styles.echo }), 'requestClose');
      expect([app.has(label('map')), options(app).length, app.sees(words.title)]).toEqual([true, 0, true]);
    });

    it('makes the image again, and the old one cannot be shared from that moment', async () => {
      const app = await making(phoneWith(3000, false));
      await app.open();
      await app.layout();
      await app.tap(label('map'));
      await app.fireEvent.press(app.screen.getByRole('radio', { name: styles.poster }));
      expect([app.isOld(), options(app).length, app.has(label('poster'))]).toEqual([true, 0, true]);
      await app.tap(label('poster'));
      await app.fireEvent.press(app.screen.getByRole('radio', { name: styles.echo }));
      await app.settle();
      await app.layout();
      // The first image and the last choice. The poster in between was never made.
      expect([app.isOld(), app.toDataURL.mock.calls.length, routes(app).length]).toEqual([false, 2, 23]);
    });

    it('is the same for another visit and after a restart', async () => {
      const phone = phoneWith(3000, false);
      const app = await making(phone);
      await app.open();
      await pick(app, 'map', 'raceNumber');
      await app.back();
      await app.tap(text.open);
      expect(app.has(label('raceNumber'))).toBe(true);
      const again = await making(phone);
      await again.open();
      expect(again.has(label('raceNumber'))).toBe(true);
    });

    it('can still be chosen when it cannot be stored', async () => {
      const app = await making(phoneWith(3000, false));
      app.phone.db.execSync("CREATE TRIGGER full BEFORE INSERT ON settings BEGIN SELECT RAISE(ABORT, 'disk full'); END");
      await app.open();
      await pick(app, 'map', 'echo');
      await app.layout();
      expect([app.has(label('echo')), app.isOld()]).toEqual([true, false]);
    });

    it('asks for no map in Poster and Echo, and brings back the choice for the map in the others', async () => {
      const app = await inStyle('poster', phoneWith());
      const mapSwitch = () => app.screen.queryByRole('switch', { name: text.parts.map })?.props.accessibilityState.checked ?? null;
      await app.layout();
      expect([app.isOld(), app.pictures().length, mapSwitch()]).toEqual([false, 0, null]);
      await pick(app, 'poster', 'echo');
      await app.layout();
      expect([app.isOld(), app.pictures().length, mapSwitch()]).toEqual([false, 0, null]);
      expect(app.drawn().texts).not.toContain(en.route.attribution);
      await pick(app, 'echo', 'raceNumber');
      expect([app.pictures().length, mapSwitch()]).toEqual([1, true]);
      await app.mapArrives();
      expect([app.isOld(), app.drawn().texts.includes(en.route.attribution)]).toEqual([false, true]);
      await app.change(text.parts.map);
      await pick(app, 'raceNumber', 'poster');
      await pick(app, 'poster', 'map');
      expect([app.pictures().length, mapSwitch()]).toEqual([1, false]);
    });

    it('asks for a map of its own size, so not that of another style', async () => {
      const app = await making();
      await app.open();
      await app.mapArrives();
      await pick(app, 'map', 'raceNumber');
      const [wide, small] = app.pictures();
      expect([app.pictures().length, small!.width < wide!.width / 2, small!.zoom < wide!.zoom]).toEqual([2, true, true]);
    });

    it('can become one without a map after the map failed', async () => {
      const app = await making();
      await app.open();
      await app.wait(30_000);
      expect(app.sees(words.mapFailed)).toBe(true);
      await pick(app, 'map', 'echo');
      await app.layout();
      expect([app.sees(words.mapFailed), app.isOld()]).toEqual([false, false]);
    });

    it.each(ALL)('%s has nothing of a hidden part of the route, also not in the rings', async (style) => {
      const app = await inStyle(style);
      await app.layout();
      const shared = routes(app);
      // Of 1001 points on 3000 metres, at least 800 metres are hidden.
      expect([shared.length > 0, shared.every(({ count }) => count <= 734)]).toEqual([true, true]);
      const ends = shared.map(({ ys }) => [Math.max(...ys), Math.min(...ys)].join());
      expect(new Set(ends).size).toBe(1);
      await app.change(text.trim);
      await app.settle();
      await app.layout();
      expect(Math.max(...routes(app).map(({ count }) => count))).toBe(1001);
    });

    it.each([['map', 'ff0b0b0c', 2], ['poster', 'ffc8ff00', 2], ['raceNumber', 'ffc8ff00', 0], ['echo', 'ffc8ff00', 2]] as const)(
      '%s has a route that can be seen, and covers what sticks out of its space', async (style, color, covers) => {
        const app = await inStyle(style);
        await app.layout();
        expect([app.drawn().strokes.at(-1), app.drawn().covers]).toEqual([color, covers]);
      },
    );

    it('has Dutch names, and makes a long name of a figure smaller in a narrow column', async () => {
      const phone = phoneWith(3000, false);
      const store = createSqlRunStore(phone.db);
      store.setLanguage('nl');
      store.setImageStyle('raceNumber');
      for (const part of ['elevation', 'total'] as const) store.setSharesPart(part, true);
      const app = await making(phone);
      await app.fireEvent.press(app.screen.getAllByRole('button', { name: / december 2026/ })[0]!);
      await app.settle();
      await app.tap(nl.share.open);
      await app.settle();
      await app.layout();
      const sizeOf = (word: string) => app.drawn().styles.find(([of]) => of === word)![2];
      expect([sizeOf('BEWEEGTIJD'), sizeOf('GEMIDDELD TEMPO') < 24, sizeOf('GEMIDDELD TEMPO') > 18]).toEqual([24, true, true]);
      await app.tap('Stijl: Startnummer');
      expect(app.screen.getAllByRole('radio').map(({ props }) => props.accessibilityLabel)).toEqual(expect.arrayContaining(['Kaart', 'Poster', 'Startnummer', 'Echo']));
    });

    const WORDS = {
      name: ['HILLS'], date: ['23 December 2026, 17:35'], time: ['23 December 2026, 17:35'], gear: ['Flash'], labels: ['Race'], description: ['Windy'],
      distance: ['3.00'], moving: ['16:40', '5:33'], elevation: ['0'], total: ['20:00', '6:40'],
    };

    it.each(ALL)('%s has each part once, and not when it is off', async (style) => {
      const phone = phoneWith(3000, false);
      const store = createSqlRunStore(phone.db);
      const gear = store.saveGear({ id: 'g', kind: 'racebike', name: 'Flash', startKm: 0 }, T0);
      store.editRun('run-1', { type: 'road', name: 'Hills', description: 'Windy', labels: ['draf:race'], gear }, null, T0);
      for (const part of ['time', 'elevation', 'total'] as const) store.setSharesPart(part, true);
      const app = await inStyle(style, phone);
      await app.layout();
      const count = (word: string) => app.drawn().texts.filter((of) => of === word).length;
      expect(app.drawn().styles.find(([word]) => word === 'Windy')?.[2]).toBe(38);
      expect(Object.values(WORDS).flat().map(count)).toEqual(Object.values(WORDS).flat().map(() => 1));
      for (const part of Object.keys(WORDS) as (keyof typeof WORDS)[]) {
        await app.change(text.parts[part]);
        await app.settle();
        await app.layout();
        expect([part, WORDS[part].map(count)]).toEqual([part, WORDS[part].map(() => 0)]);
        const others = Object.entries(WORDS).filter(([name]) => name !== part && !(['date', 'time'].includes(part) && ['date', 'time'].includes(name)));
        expect(others.flatMap(([, all]) => all).every((word) => count(word) === 1)).toBe(true);
        await app.change(text.parts[part]);
        await app.settle();
      }
    });

    it.each(['poster', 'raceNumber'] as const)('%s has the first figure that is on in large letters', async (style) => {
      const app = await inStyle(style);
      await app.layout();
      const sizeOf = (word: string) => app.drawn().styles.find(([of]) => of === word)?.[2] ?? 0;
      expect([sizeOf('3.00') > 200, sizeOf('16:40') < 100, app.drawn().texts.includes('DISTANCE')]).toEqual([true, true, false]);
      await app.change(text.parts.distance);
      await app.settle();
      await app.layout();
      expect([sizeOf('3.00'), sizeOf('16:40') > 200, sizeOf('5:33') < 100]).toEqual([0, true, true]);
    });

    it.each(ALL)('%s has the name in green, and no route when it is too short to hide its ends', async (style) => {
      const app = await inStyle(style, phoneWith(600));
      await app.layout();
      expect([app.pictures().length, app.sees(text.tooShort), app.isOld(), routes(app)]).toEqual([0, true, false, []]);
      expect(app.drawn().styles.find(([word]) => word === 'ESCAPE RUN')).toEqual(['ESCAPE RUN', 'ffc8ff00', 44]);
      for (const word of ['0.60', '3:20', '5:33']) expect(app.drawn().texts.filter((of) => of === word)).toHaveLength(1);
    });

    it('opens its list below the row, or above it when only that has room', () => {
      const row = { x: 16, y: 300, width: 328, height: 56 };
      expect(placeList(row, 640, 1)).toEqual({ left: 16, width: 328, top: 356 });
      expect(placeList({ ...row, y: 500 }, 640, 1)).toEqual({ left: 16, width: 328, bottom: 140 });
      expect(placeList(row, 640, 1.5)).toEqual({ left: 16, width: 328, bottom: 340 });
      // No room at all: the end of the list is then nearer than its beginning.
      expect(placeList({ ...row, y: 100 }, 200, 1)).toEqual({ left: 16, width: 328, top: 156 });
    });
  });
});
