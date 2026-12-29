import { createDecipheriv } from 'node:crypto';
import type * as ReactNative from 'react-native';
import { analyzeRun } from '../../src/core/runAnalysis';
import { parseShareHash } from '../../src/core/sharing/link';
import { FIRST_CHOICES } from '../../src/core/sharing/choices';
import { parseSharedRun, toSharedRun } from '../../src/core/sharing/payload';
import { ACTIVITY_ICONS } from '../../src/core/activityIcons';
import type { ActivityType } from '../../src/core/activityType';
import { createSqlRunStore } from '../../src/data/sqlRunStore';
import en from '../../src/locales/en.json';
import { fixAt, newRun } from '../support/fixtures';
import { ACTIVITY, closeApp, launch, T0 } from '../support/launch';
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
const DAY = 86_400_000;

type Request = { method: string; url: string; code: string; body?: string };
let requests: Request[];
/** Encrypted runs by id. */
let online: Map<string, { code: string; body: string }>;
let refuses: number | 'offline' | null;
let hold: Promise<void> | null;
let server: jest.Mock;
/** How far the clock of the phone is ahead of the server. */
let phoneAhead: number;

const answer = (status: number, body?: object) => ({ status, json: async () => { if (!body) throw new Error('no JSON'); return body; } });

beforeEach(() => {
  jest.useFakeTimers({ now: T0 });
  requests = [];
  online = new Map();
  refuses = null;
  hold = null;
  phoneAhead = 0;
  server = jest.fn(async (url: string, init: { method: string; headers: Record<string, string>; body?: string }) => {
    const code = init.headers['X-Draf-Delete-Code']!;
    const id = url.split('/').pop()!;
    requests.push({ method: init.method, url, code, body: init.body });
    await hold;
    if (refuses === 'offline') throw new TypeError('Network request failed');
    if (refuses) return answer(refuses, { error: 'too_many' });
    if (init.method === 'PUT') {
      online.set(id, { code, body: init.body! });
      return answer(201, { expiresAt: Date.now() - phoneAhead + 7 * DAY });
    }
    if (online.get(id)?.code !== code) return answer(404, { error: 'not_found' });
    online.delete(id);
    return answer(204);
  });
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

type Drawn = { type: string; props: Record<string, unknown>; children: unknown[] | null };
function count(tree: unknown, matches: (node: Drawn) => boolean): number {
  if (Array.isArray(tree)) return tree.reduce<number>((sum, item) => sum + count(item, matches), 0);
  if (typeof tree !== 'object' || tree === null) return 0;
  const node = tree as Drawn;
  return Number(matches(node)) + count(node.children, matches);
}

async function start(phone: Phone) {
  const app = await launch(phone);
  // Loading the app installs Expo's fetch, so this has to come after it.
  globalThis.fetch = server as never;
  const RN: typeof ReactNative = require('react-native');
  const menu = jest.spyOn(RN.Share, 'share').mockResolvedValue({ action: 'sharedAction' } as never);
  const screen = () => app.screen;
  const change = async (name: string) => { await app.fireEvent.press(screen().getByRole('switch', { name })); };
  const shares = () => menu.mock.calls;
  /** From the page of the activity. */
  const shareAs = async (as: string) => { await app.tap(text.open); await app.tap(as); };
  return Object.assign(app, {
    change, shares,
    /** The switches that are on. */
    labels: () => screen().getAllByRole('switch').filter(({ props }) => props.accessibilityState.checked).map(({ props }) => String(props.accessibilityLabel)),
    isOff: (name: string) => screen().getByRole('button', { name }).props.accessibilityState.disabled === true,
    lastLink: () => (shares().at(-1)![0] as { message: string }).message,
    menu, RN,
    sees: (words: string | RegExp) => screen().queryByText(words) !== null,
    has: (name: string) => screen().queryByRole('button', { name }) !== null,
    open: async () => { await app.openActivity(); await shareAs(text.link); },
    shareAs,
    mapShown: () => app.report(() => app.native.mapState.map!.onDidFinishRenderingMapFully()),
    label: (name: string) => screen().queryByLabelText(name) !== null,
    choose: async (metres: string) => {
      await app.fireEvent.press(screen().getByRole('radio', { name: `${metres} metres` }));
    },
    toggle: () => change(text.trim),
    /** Makes the link. The share menu opens with it. */
    create: async () => {
      await app.tap(text.send);
      await app.wait(0);
    },
    /** Drawings on the screen, apart from the three icons in the bar above the list and the icons of the two activities. */
    drawings: () => count(screen().toJSON(), (node) => node.type === 'RNSVGSvgViewAndroid') - 5,
    dashes: () => count(screen().toJSON(), (node) => Array.isArray(node.props.strokeDasharray)),
    icons: () => screen().getAllByRole('button', { name: ACTIVITY })
      .map((item) => String(item.props.accessibilityLabel).endsWith(`, ${en.list.shared}`)),
    confirmRemove: async () => {
      const buttons = screen().getAllByRole('button', { name: text.remove });
      await app.fireEvent.press(buttons[buttons.length - 1]!);
      await app.wait(0);
    },
  });
}

/** What someone with the link sees. */
function open(link: string) {
  const { id, key } = parseShareHash(new URL(link).hash)!;
  const sealed = Buffer.from(online.get(id)!.body, 'base64');
  const decipher = createDecipheriv('aes-256-gcm', Buffer.from(key, 'base64url'), sealed.subarray(0, 12));
  decipher.setAuthTag(sealed.subarray(-16));
  return parseSharedRun(Buffer.concat([decipher.update(sealed.subarray(12, -16)), decipher.final()]).toString())!;
}
const north = ([lat]: [number, number]) => (lat + 45) * 111195;

it('shares a run: the link opens the same figures and only the visible part of the route', async () => {
  const phone = phoneWith();
  const app = await start(phone);
  expect([app.icons(), app.drawings()]).toEqual([[false, false], 0]);
  await app.open();
  expect(app.sees(text.who)).toBe(true);
  expect(requests).toEqual([]);
  await app.create();

  expect(app.sees('This activity is online until 30 December 2026, 18:35.')).toBe(true);
  await app.tap(text.send);
  const { message } = app.menu.mock.calls[0]![0] as { message: string };
  expect(message).toMatch(/^https:\/\/share\.draf\.run\/#[\w-]{22}\.[\w-]{43}$/);
  await app.tap(text.copy);
  expect(phone.clipboard!.text).toBe(message);

  const shared = open(message);
  const data = createSqlRunStore(phone.db).loadRun('run-1')!;
  const analysis = analyzeRun(data)!;
  expect(shared).toEqual({ ...toSharedRun(data.run, analysis, analysis.points, { ...FIRST_CHOICES, map: true }), route: shared.route });
  const places = shared.route!.flat().map(north);
  expect(Math.min(...places)).toBeGreaterThan(399);
  expect(Math.min(...places)).toBeLessThan(501);
  expect(3000 - Math.max(...places)).toBeGreaterThan(399);
  expect(3000 - Math.max(...places)).toBeLessThan(501);

  // The server gets neither the key nor anything it can read.
  const { key } = parseShareHash(new URL(message).hash)!;
  expect(requests).toHaveLength(1);
  expect(JSON.stringify(requests)).not.toContain(key);
  expect(requests[0]!.body).toMatch(/^[A-Za-z0-9+/]+=*$/);

  await app.back();
  await app.back();
  expect([app.icons(), app.drawings()]).toEqual([[true, false], 1]);
});

it('opens the share menu once with the new link, and then shows the link instead of the choices', async () => {
  const phone = phoneWith();
  const app = await start(phone);
  await app.open();
  const press = app.button(text.send).props.onClick as (event: object) => void;
  // Twice, before the button is off.
  await app.report(() => { press({}); press({}); });
  expect([app.shares().length, online.size, requests.length]).toEqual([1, 1, 1]);
  const link = app.lastLink();
  expect(open(link).distanceM).toBeCloseTo(3000, 0);
  expect([app.sees(text.linkTitle), app.sees(text.who), app.screen.queryAllByRole('switch').length]).toEqual([true, false, 0]);
  await app.tap(text.copy);
  expect(phone.clipboard!.text).toBe(link);
  await app.tap(text.send);
  expect([app.lastLink(), app.shares().length, requests.length]).toEqual([link, 2, 1]);
  await app.back();
  expect([app.mode(), app.has(text.send), app.has(text.copy), app.has(text.remove)]).toEqual(['activity', true, true, true]);
  await app.shareAs(text.link);
  expect([app.has(text.copy), app.shares().length]).toEqual([true, 2]);
});

it('removes the link on its own page, which then has the choices again', async () => {
  const app = await start(phoneWith());
  await app.open();
  await app.create();
  let answered = () => {};
  hold = new Promise((resolve) => { answered = resolve; });
  await app.tap(text.remove);
  await app.confirmRemove();
  expect(app.isOff(text.send)).toBe(true);
  await app.report(answered);
  hold = null;
  expect([app.sees(text.who), app.has(text.remove), app.isOff(text.send), online.size]).toEqual([true, false, false, 0]);
  await app.create();
  expect([app.shares().length, online.size]).toEqual([2, 1]);
});

it.each([
  ['went back', async (app: Awaited<ReturnType<typeof start>>) => app.back()],
  ['left Draf', async (app: Awaited<ReturnType<typeof start>>) => app.appState('background')],
])('opens no share menu when the runner %s during the upload', async (_, leave) => {
  let arrive = () => {};
  hold = new Promise((resolve) => { arrive = resolve; });
  const app = await start(phoneWith());
  await app.open();
  await app.create();
  expect([app.sees(text.creating), app.isOff(text.send)]).toEqual([true, true]);
  await leave(app);
  await app.report(arrive);
  await app.appState('active');
  expect([app.shares().length, online.size, app.has(text.copy)]).toEqual([0, 1, true]);
});

it('chooses between an image and a link in a menu, which contacts nothing', async () => {
  const app = await start(phoneWith());
  await app.openActivity();
  await app.tap(text.open);
  expect([app.has(text.image), app.has(text.link), app.has(en.activity.download)]).toEqual([true, true, false]);
  await app.tap(en.activity.closeMenu);
  expect([app.mode(), app.has(text.image)]).toEqual(['activity', false]);
  await app.tap(en.activity.more);
  expect([app.has(text.image), app.has(en.activity.download)]).toEqual([false, true]);
  expect([requests, app.native.mapState.pictures]).toEqual([[], []]);
});

it.each([-400, 400])('shows the link when the clock of the phone is %i days off', async (days) => {
  phoneAhead = days * DAY;
  const app = await start(phoneWith());
  await app.open();
  await app.create();
  expect([app.has(text.send), app.has(text.remove), online.size]).toEqual([true, true, 1]);
});

it('links to the privacy page', async () => {
  const app = await start(phoneWith());
  const openURL = jest.spyOn(app.RN.Linking, 'openURL').mockResolvedValue(undefined as never);
  await app.open();
  await app.fireEvent.press(app.screen.getByRole('link', { name: text.privacy }));
  expect(openURL.mock.calls).toEqual([['https://draf.run/privacy.html']]);
});

it('cuts off what the runner chose', async () => {
  const app = await start(phoneWith());
  await app.open();
  expect(app.screen.getByRole('radio', { name: '400 metres' }).props.accessibilityState).toMatchObject({ checked: true });
  await app.choose('1,000');
  await app.create();
  await app.tap(text.send);
  const places = open((app.menu.mock.calls[0]![0] as { message: string }).message).route!.flat().map(north);
  expect(Math.min(...places)).toBeCloseTo(1000, 0);
  expect(3000 - Math.max(...places)).toBeCloseTo(1000, 0);
});

it('warns when trimming is off, and then shares everything; the next time it is on again', async () => {
  const app = await start(phoneWith());
  await app.open();
  expect([app.sees(text.untrimmed), app.dashes()]).toEqual([false, 2]);
  await app.toggle();
  expect([app.sees(text.untrimmed), app.dashes()]).toEqual([true, 0]);
  expect(app.screen.queryAllByRole('radio')).toEqual([]);
  await app.create();
  await app.tap(text.send);
  expect(north(open((app.menu.mock.calls[0]![0] as { message: string }).message).route![0]![0]!)).toBeCloseTo(0, 0);
  await app.tap(text.remove);
  await app.confirmRemove();
  await app.back();
  await app.shareAs(text.link);
  expect(app.sees(text.untrimmed)).toBe(false);
});

it('shares a route that is too short without a map', async () => {
  const app = await start(phoneWith(600));
  await app.open();
  expect(app.sees(text.tooShort)).toBe(true);
  await app.create();
  await app.tap(text.send);
  const shared = open((app.menu.mock.calls[0]![0] as { message: string }).message);
  expect([shared.route, shared.shape]).toEqual([undefined, undefined]);
  expect(shared.distanceM).toBeCloseTo(600, 0);
});

it.each(['offline', 429, 503, 500] as const)('says that sharing does not work when the server answers %s', async (problem) => {
  const app = await start(phoneWith());
  await app.open();
  refuses = problem;
  await app.create();
  expect(app.sees(text.failed)).toBe(true);
  refuses = null;
  await app.create();
  expect(app.sees(/^This activity is online until/)).toBe(true);
  expect(online.size).toBe(1);
});

it('goes on when Android destroys the screen during the upload', async () => {
  let arrive = () => {};
  hold = new Promise((resolve) => { arrive = resolve; });
  const app = await start(phoneWith());
  await app.open();
  await app.create();
  expect(app.sees(text.creating)).toBe(true);
  await app.recreate();
  await app.openActivity();
  expect(app.has(text.creating)).toBe(true);
  await app.report(arrive);
  expect(app.has(text.send)).toBe(true);
});

it('says on the activity page that sharing failed after the runner went back', async () => {
  let arrive = () => {};
  hold = new Promise((resolve) => { arrive = resolve; });
  const app = await start(phoneWith());
  await app.open();
  await app.create();
  await app.back();
  refuses = 'offline';
  await app.report(arrive);
  expect([app.sees(text.failed), app.has(text.open)]).toEqual([true, true]);
  await app.shareAs(text.link);
  expect(app.sees(text.failed)).toBe(false);
});

it('removes an upload that was cut off because Android closed the app', async () => {
  const phone = phoneWith();
  const [id, code] = ['i'.repeat(22), 'c'.repeat(43)];
  createSqlRunStore(phone.db).addShare({ id, runId: 'run-1', key: 'k', deleteCode: code, createdAt: T0 - 3_600_000 });
  online.set(id, { code, body: '' });
  const app = await start(phone);
  await app.appState('background');
  await app.appState('active');
  await app.wait(0);
  expect([online.size, app.icons()]).toEqual([0, [false, false]]);
});

it('removes the link at once when a shared activity is deleted', async () => {
  const app = await start(phoneWith());
  await app.open();
  await app.create();
  await app.back();
  await app.fromMenu(en.deleteActivity.open);
  await app.tap(en.deleteActivity.confirm);
  await app.wait(0);
  expect([app.mode(), online.size]).toEqual(['idle', 0]);
});

it('gives up after a minute without an answer', async () => {
  server.mockImplementationOnce((_: string, { signal }: { signal: AbortSignal }) =>
    new Promise((_resolve, reject) => { signal.addEventListener('abort', () => reject(new Error('aborted'))); }));
  const app = await start(phoneWith());
  await app.open();
  await app.create();
  await app.wait(59_000);
  expect(app.sees(text.failed)).toBe(false);
  await app.wait(1000);
  expect(app.sees(text.failed)).toBe(true);
});

it('removes a link after confirming, and keeps it when the server cannot be reached', async () => {
  const app = await start(phoneWith());
  await app.open();
  await app.create();
  await app.tap(text.remove);
  expect(app.sees(text.removeText)).toBe(true);
  await app.tap(text.cancel);
  expect(online.size).toBe(1);

  refuses = 'offline';
  await app.tap(text.remove);
  await app.confirmRemove();
  expect([app.sees(text.removeFailed), app.has(text.send), online.size]).toEqual([true, true, 1]);

  refuses = null;
  await app.tap(text.remove);
  await app.confirmRemove();
  expect([app.sees(text.removeFailed), app.has(text.copy), app.has(text.who), online.size]).toEqual([false, false, false, 0]);
  await app.back();
  await app.back();
  expect(app.icons()).toEqual([false, false]);
});

it('says that deleting also removes the link, and does that later when there is no connection', async () => {
  const app = await start(phoneWith());
  await app.openActivity();
  await app.fromMenu(en.deleteActivity.open);
  expect(app.sees(new RegExp(en.deleteActivity.shared))).toBe(false);
  await app.tap(en.deleteActivity.cancel);
  await app.shareAs(text.link);
  await app.create();
  await app.back();
  refuses = 'offline';
  await app.fromMenu(en.deleteActivity.open);
  expect(app.sees(`${en.deleteActivity.notBackedUp} ${en.deleteActivity.shared}`)).toBe(true);
  await app.tap(en.deleteActivity.confirm);
  await app.wait(0);
  expect([app.mode(), online.size]).toEqual(['idle', 1]);

  refuses = null;
  await app.appState('background');
  await app.appState('active');
  await app.wait(0);
  expect(online.size).toBe(0);
});

it('forgets the link after seven days', async () => {
  const app = await start(phoneWith());
  await app.open();
  await app.create();
  await app.back();
  await app.back();
  await app.appState('background');
  jest.setSystemTime(Date.now() + 7 * DAY);
  await app.appState('active');
  await app.wait(0);
  expect(app.icons()).toEqual([false, false]);
  await app.openActivity();
  expect(app.has(text.open)).toBe(true);
});

it('cannot share an activity without GPS points', async () => {
  const app = await start(phoneWith());
  await app.openActivity(1);
  expect(app.has(en.edit.title)).toBe(true);
  expect(app.button(text.open).props.accessibilityState).toMatchObject({ disabled: true });
  await app.tap(text.open);
  expect(app.has(text.image)).toBe(false);
});

it('goes back to the activity with the back key', async () => {
  const app = await start(phoneWith());
  await app.open();
  await app.back();
  expect([app.has(en.edit.title), app.has(text.open)]).toEqual([true, true]);
});

it('keeps the map that is shown once after the share screen', async () => {
  const app = await start(phoneWith(3000, false));
  await app.openActivity();
  await app.tap(en.route.once);
  await app.shareAs(text.link);
  expect(app.sees(text.linkTitle)).toBe(true);
  await app.report(() => app.RN.DeviceEventEmitter.emit('hardwareBackPress'));
  expect([app.has(text.open), app.has(en.route.once)]).toEqual([true, false]);
});

describe('the map', () => {
  const TILE_ERROR = { level: 'error', tag: 'Mbgl', message: 'Failed to load tile 1/2/3' };
  it('dashes what is not shared, follows the choice, and stays there meanwhile', async () => {
    const app = await start(phoneWith());
    await app.open();
    expect(app.label(text.previewAlt)).toBe(true);
    await app.mapShown();
    expect([app.drawings(), app.label(text.previewAlt), app.sees(en.route.loading)]).toEqual([1, true, false]); // the icon on the button
    /** Where each part starts and ends, in metres along the route. */
    const parts = () => app.native.mapState.route.map(({ properties, geometry }) => {
      const places = geometry.coordinates.flat().map(([, lat]) => north([lat, 0]));
      return [properties.isHidden, Math.round(places[0]!), Math.round(places.at(-1)!)] as const;
    });
    const marks = () => app.native.mapState.marks.map(([, lat]) => Math.round(north([lat, 0])));

    // Only the parts that are not shared are dashed, and nothing else is drawn over them.
    expect(app.native.mapState.layers.map(({ filter, paint }) => [filter, Array.isArray(paint['line-dasharray'])])).toEqual([
      [['==', ['get', 'isHidden'], true], true],
      [['==', ['get', 'isHidden'], false], false],
      [['==', ['get', 'isHidden'], false], false],
    ]);

    const [start400, finish400, shared400] = parts();
    expect([start400![0], finish400![0], shared400![0]]).toEqual([true, true, false]);
    expect([start400![1], finish400![2]]).toEqual([0, 3000]);
    expect([start400![2], finish400![1]]).toEqual([shared400![1], shared400![2]]);
    expect(shared400![1]).toBeGreaterThan(399);
    expect(marks()).toEqual([shared400![1], shared400![2]]);

    await app.choose('1,000');
    expect(parts()).toEqual([[true, 0, 1000], [true, 2000, 3000], [false, 1000, 2000]]);
    expect(marks()).toEqual([1000, 2000]);
    await app.toggle();
    expect(parts()).toEqual([[false, 0, 3000]]);
    expect([app.label(en.route.mapAlt), app.native.mapState.opened]).toEqual([true, 2]); // one of them on the activity page
  });

  it.each([
    ['a tile that fails', (app: Awaited<ReturnType<typeof start>>) => app.report(() => app.native.mapState.log!(TILE_ERROR))],
    ['no answer', (app: Awaited<ReturnType<typeof start>>) => app.wait(10_000)],
  ])('leaves the line after %s, can try again, and does not stop sharing', async (_, fail) => {
    const app = await start(phoneWith());
    await app.open();
    expect([app.sees(en.route.loading), app.dashes()]).toEqual([true, 2]);
    await fail(app);
    expect([app.sees(en.route.failed), app.native.mapState.map, app.dashes()]).toEqual([true, null, 2]);
    await app.tap(en.route.retry);
    expect([app.sees(en.route.failed), app.native.mapState.opened]).toEqual([false, 3]);
    await fail(app);
    await app.create();
    expect(online.size).toBe(1);
  });

  it('has nothing to show when all points are in one place, and that can still be shared', async () => {
    const phone: Phone = jest.requireActual('../support/native').newPhone();
    const store = createSqlRunStore(phone.db);
    const at = T0 - 3_600_000;
    store.setAlwaysShowsMap(true);
    store.createRun(newRun({ id: 'run-1', startedAt: at }));
    for (let i = 0; i < 10; i++) store.appendFix('run-1', 0, { ...fixAt(0, 0), t: at + i * 1000 });
    store.finish('run-1', at + 10_000, { elapsedMs: 10_000, distanceM: 0, pointCount: 10 });
    const app = await start(phone);
    await app.openActivity();
    await app.shareAs(text.link);
    expect([app.sees(text.tooShort), app.native.mapState.loaded]).toEqual([true, false]);
    await app.create();
    expect(online.size).toBe(1);
  });

  it('comes when a route that was too short is shared completely', async () => {
    const app = await start(phoneWith(600));
    await app.open();
    expect([app.sees(text.tooShort), app.native.mapState.opened]).toEqual([true, 1]);
    await app.toggle();
    await app.mapShown();
    expect([app.sees(text.tooShort), app.label(en.route.mapAlt)]).toEqual([false, true]);
  });
});

it('has what a link means before the choices', async () => {
  const app = await start(phoneWith());
  await app.open();
  const words = app.screen.getAllByText(/./).map((item) => item.props.children as unknown);
  const places = [text.linkTitle, text.send, text.who, text.privacy, en.route.title, text.what].map((part) => words.indexOf(part));
  expect(places).not.toContain(-1);
  expect(places).toEqual([...places].sort((a, b) => a - b));
});

describe('what is shared', () => {
  const parts = text.parts;
  const FIRST = [text.trim, parts.date, parts.name, parts.distance, parts.moving];
  const isOn = (app: Awaited<ReturnType<typeof start>>, name: string) =>
    app.screen.getByRole('switch', { name }).props.accessibilityState as { checked: boolean; disabled: boolean };

  it.each([text.image, text.link])('has all switches in the agreed order, with those that are on at first: %s', async (as) => {
    const app = await start(phoneWith(3000, false));
    await app.openActivity();
    await app.shareAs(as);
    expect(app.labels()).toEqual(FIRST);
    expect(app.screen.getAllByRole('switch').map((item) => item.props.accessibilityLabel)).toEqual([
      text.trim, parts.date, parts.name, parts.map, parts.distance, parts.moving, parts.time, parts.elevation, parts.total,
    ]);
  });

  it('is the same for the image and the link, except the map and the hidden ends', async () => {
    const app = await start(phoneWith(3000, false));
    await app.openActivity();
    await app.shareAs(text.image);
    for (const part of [parts.name, parts.time, parts.map, text.trim]) await app.change(part);
    await app.back();
    await app.shareAs(text.link);
    expect(app.labels()).toEqual([text.trim, parts.date, parts.distance, parts.moving, parts.time]);
  });

  it('is only the shape without a map: nothing contacts OpenStreetMap, and the link has no coordinates', async () => {
    const app = await start(phoneWith(3000, false));
    await app.open();
    expect([app.sees(text.shape), app.label(text.previewAlt)]).toEqual([true, true]);
    await app.create();
    expect(app.native.mapState.loaded).toBe(false);
    await app.tap(text.send);
    const shared = open(app.lastLink());
    expect([shared.route, shared.shape!.length, shared.name, shared.date, shared.time, shared.total, shared.elevation])
      .toEqual([undefined, 1, 'Escape Run', '2026-12-23', undefined, undefined, undefined]);
  });

  it('is exactly what the runner chose, in the link and the next time, except the map and the hidden ends', async () => {
    const phone = phoneWith(3000, false);
    let app = await start(phone);
    await app.open();
    for (const part of [parts.map, parts.name, parts.date, parts.distance, parts.elevation]) await app.change(part);
    await app.toggle();
    await app.create();
    await app.tap(text.send);
    expect(Object.keys(open(app.lastLink())).sort()).toEqual(['elevation', 'moving', 'route', 'type', 'version']);

    await app.tap(text.remove);
    await app.confirmRemove();
    app = await start(phone);
    await app.open();
    expect(app.labels()).toEqual([FIRST[0], parts.moving, parts.elevation]);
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
    await app.create();
    await app.tap(text.send);
    const shared = open(app.lastLink());
    expect([shared.elevation, shared.heights, JSON.stringify(shared.splits).includes('elevation')]).toEqual([undefined, undefined, false]);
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
      let root = app.screen.getAllByText(words.title)[0] as unknown as Node & { parent: Node | null };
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
        /** Of each text: its colour and size. */
        styles: drawn.filter(({ type }) => type === 'RNSVGText').map((node) => {
          const span = node.children.find((child) => typeof child === 'object') as unknown as Node;
          const { fill, font } = node.props as { fill: { payload: number }; font: { fontSize: unknown } };
          return [span.props.content, (fill.payload >>> 0).toString(16), Number(font.fontSize)] as const;
        }),
      }),
      pictures: () => app.native.mapState.pictures,
      open: async () => { await app.openActivity(); await app.shareAs(text.image); },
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
    expect(texts).toEqual([en.route.attribution, 'Escape Run', '23 December 2026', 'DISTANCE', '3.00', 'KM', 'MOVING TIME', '16:40', 'MOVING PACE', '5:33', '/KM', 'DRAF', words.slogan, 'draf.run']);
    const ys = paths[0]!.match(/-?[\d.]+/g)!.map(Number).filter((_, i) => i % 2 === 1);
    // From the bottom to the top of the shared part. What is hidden is not in it.
    expect([Math.max(...ys), Math.min(...ys)]).toEqual([870, 90]);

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

  it('has at most four lines of the description, and none when it is off or not there', async () => {
    const described = (description: string | null) => {
      const phone = phoneWith(3000, false);
      createSqlRunStore(phone.db).editRun('run-1', { type: 'road', name: null, description }, null, T0);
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

  it('has only white text besides the logo and the credit, and all figures in the same size', async () => {
    const app = await making();
    await app.open();
    for (const part of [text.parts.total, text.parts.elevation]) await app.change(part);
    await app.settle();
    await app.mapArrives();
    const { styles } = app.drawn();
    expect(styles.filter(([, color]) => color !== 'ffffffff').map(([word]) => word)).toEqual([en.route.attribution, 'DRAF']);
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

  it.each(['mountainbiking', 'walking'] as const)('always has the icon, also when the name and date are off: %s', async (type) => {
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

  it('cuts off a long name, so that it does not run over the date', async () => {
    const phone = phoneWith(3000, false);
    const name = 'W'.repeat(60);
    createSqlRunStore(phone.db).editRun('run-1', { type: 'road', name, description: null }, null, T0);
    const app = await making(phone);
    await app.open();
    await app.layout();
    const [shown] = app.drawn().texts as string[];
    expect(shown).toMatch(/^W{5,20}…$/);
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
    expect([app.isOld(), app.label(words.alt), app.drawn().texts.includes('Escape Run')]).toEqual([false, true, false]);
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
    expect([app.drawn().texts.includes('Escape Run'), app.drawn().texts.includes('23 December 2026'), app.isOld()]).toEqual([true, false, false]);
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
    expect([app.isOld(), app.drawn().texts.includes('Escape Run')]).toEqual([false, false]);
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
    await app.shareAs(text.image);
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
    expect(app.drawn().texts).toEqual(['Escape Run', '23 December 2026', 'DISTANCE', '0.60', 'KM', 'MOVING TIME', '3:20', 'MOVING PACE', '5:33', '/KM', 'DRAF', words.slogan, 'draf.run']);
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

  it('is possible for a run that has a link, which stays as it is', async () => {
    const app = await making();
    await app.openActivity();
    await app.shareAs(text.link);
    await app.create();
    await app.back();
    await app.shareAs(text.image);
    await app.mapArrives();
    await app.tap(text.send);
    expect([app.shareAsync.mock.calls.length, requests.length]).toEqual([1, 1]);
  });
});

it('contacts no server until the runner shares something', async () => {
  const app = await start(phoneWith());
  await app.open();
  await app.back();
  await app.appState('background');
  await app.appState('active');
  await app.wait(1000);
  expect(requests).toEqual([]);
});
