import { createSqlRunStore } from '../../src/data/sqlRunStore';
import en from '../../src/locales/en.json';
import nl from '../../src/locales/nl.json';
import { ACTIVITY_ICONS } from '../../src/core/activityIcons';
import type { ActivityType } from '../../src/core/activityType';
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

beforeEach(() => jest.useFakeTimers({ now: T0 }));
afterEach(async () => {
  await closeApp();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

type App = Awaited<ReturnType<typeof launch>>;
const newPhone = (): Phone => jest.requireActual('../support/native').newPhone();
/** Activities of 3 km at 18 km/h. The first is the newest. */
function phoneWith(...types: ActivityType[]): Phone {
  const phone = newPhone();
  const store = createSqlRunStore(phone.db);
  types.forEach((type, n) => {
    const at = T0 - (n + 1) * 3_600_000;
    store.createRun(newRun({ id: `run-${n}`, type, startedAt: at }));
    for (let i = 0; i <= 600; i++) store.appendFix(`run-${n}`, 0, { ...fixAt(0, i * 5), t: at + i * 1000 });
    store.finish(`run-${n}`, at + 600_000, { elapsedMs: 600_000, distanceM: 3000, pointCount: 601 });
  });
  return phone;
}
const typeOf = (phone: Phone, n = 0) => createSqlRunStore(phone.db).loadRun(`run-${n}`)!.run.type;
const chosen = (app: App) => app.screen.getAllByRole('radio').filter(({ props }) => props.accessibilityState.checked).map(({ props }) => props.accessibilityLabel);
const choose = (app: App, name: string) => app.fireEvent.press(app.screen.getByRole('radio', { name }));
const icons = (app: App) => {
  const found: string[] = [];
  const walk = (node: unknown): void => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (typeof node !== 'object' || node === null) return;
    const { type, props, children } = node as { type: string; props: { d?: string }; children: unknown };
    if (type === 'RNSVGPath') found.push(...Object.keys(ACTIVITY_ICONS).filter((name) => ACTIVITY_ICONS[name as ActivityType] === props.d));
    walk(children);
  };
  walk(app.screen.toJSON());
  return found;
};
/** Everything that is on the screen or read aloud. */
const words = (app: App) => {
  const found: string[] = [];
  const walk = (node: unknown): void => {
    if (typeof node === 'string') found.push(node);
    if (Array.isArray(node)) return node.forEach(walk);
    if (typeof node !== 'object' || node === null) return;
    const { props, children } = node as { props: { accessibilityLabel?: string }; children: unknown };
    found.push(props.accessibilityLabel ?? '');
    walk(children);
  };
  walk(app.screen.toJSON());
  return found.join('\n');
};

describe('before the start', () => {
  it('has eight types, first with road running, and records the chosen one', async () => {
    const phone = newPhone();
    const app = await launch(phone);
    await app.tap('Go');
    expect(app.screen.getAllByRole('radio').map(({ props }) => props.accessibilityLabel))
      .toEqual(['Road running', 'Trailrunning', 'Bootcamp', 'Walking', 'Cycling', 'Mountainbiking', 'Outdoor swimming', 'Other']);
    expect(chosen(app)).toEqual(['Road running']);
    await choose(app, 'Cycling');
    expect(chosen(app)).toEqual(['Cycling']);
    await app.tap('Start');
    expect([app.mode(), app.screen.queryAllByRole('radio')]).toEqual(['recording', []]);
    expect(phone.db.getAllSync('SELECT type FROM runs', [])).toEqual([{ type: 'cycling' }]);
  });

  it('starts with the last recorded type, also after a restart, and not with one that was only looked at', async () => {
    const phone = newPhone();
    createSqlRunStore(phone.db).setLastType('walking');
    let app = await launch(phone);
    await app.tap('Go');
    expect(chosen(app)).toEqual(['Walking']);
    await choose(app, 'Mountainbiking');
    await app.back();
    app = await launch(phone);
    await app.tap('Go');
    expect(chosen(app)).toEqual(['Walking']);
    await choose(app, 'Trailrunning');
    await app.tap('Start');
    expect(createSqlRunStore(phone.db).lastType()).toBe('trail');
  });

  it('still records when the last type cannot be stored', async () => {
    const phone = newPhone();
    const app = await launch(phone);
    phone.db.execSync("CREATE TRIGGER full BEFORE INSERT ON settings BEGIN SELECT RAISE(ABORT, 'disk full'); END");
    await app.tap('Go');
    await choose(app, 'Cycling');
    await app.tap('Start');
    expect(app.mode()).toBe('recording');
  });
});

it('shows the icon, the name for screen readers and the right unit of each activity in the list', async () => {
  const app = await launch(phoneWith('road', 'trail', 'walking', 'cycling', 'mountainbiking'));
  for (let i = 0; i < 5; i++) await app.wait(1);
  expect(icons(app)).toEqual(['road', 'trail', 'walking', 'cycling', 'mountainbiking']);
  const labels = app.screen.getAllByRole('button', { name: ACTIVITY }).map(({ props }) => String(props.accessibilityLabel));
  expect(labels.map((label) => label.split(', ')[0])).toEqual(['Road running', 'Trailrunning', 'Walking', 'Cycling', 'Mountainbiking']);
  expect(labels.map((label) => /(3:20 per kilometre|18\.0 kilometres per hour)$/.exec(label)?.[1]))
    .toEqual([...Array(3).fill('3:20 per kilometre'), ...Array(2).fill('18.0 kilometres per hour')]);
  expect([app.screen.getAllByText('3:20').length, app.screen.getAllByText('18.0').length]).toEqual([3, 2]);
});

describe('on the page of an activity', () => {
  it('changes the type, and everything on the page and in the list follows', async () => {
    const phone = phoneWith('road');
    const app = await launch(phone);
    await app.openActivity();
    expect(words(app)).not.toMatch(/km\/h|speed/i);
    app.screen.getByText('Daylight Run', { exact: false });
    await app.tap(en.edit.title);
    expect(chosen(app)).toEqual(['Road running']);
    expect(app.screen.queryByText(en.type.hint)).toBeNull();
    await choose(app, 'Cycling');
    app.screen.getByText(en.type.hint);
    // The name from Draf follows the type.
    app.screen.getByDisplayValue('Daylight Ride');
    expect(typeOf(phone)).toBe('road');
    await app.tap(en.edit.save);
    expect([typeOf(phone), app.screen.queryAllByRole('radio')]).toEqual(['cycling', []]);
    for (const label of ['Moving speed 18.0 km/h', 'Average speed 18.0 km/h', 'Km 1, Time 3:20, Km/h 18.0, Climb 0 m', en.charts.speedAlt]) {
      app.screen.getByLabelText(label);
    }
    app.screen.getByText('Daylight Ride', { exact: false });
    // The list behind the page follows on going back.
    const [page, list] = words(app).split('Road running, Daylight Run');
    expect(list).toBeDefined();
    expect(page).not.toMatch(/\bpace|\/km$/im);
    await app.back();
    app.screen.getByRole('button', { name: /^Cycling, .* 18\.0 kilometres per hour$/ });
    expect(createSqlRunStore(phone.db).lastType()).toBe('road');
  });

  it('changes nothing with Cancel or the back key', async () => {
    const phone = phoneWith('walking');
    const app = await launch(phone);
    await app.openActivity();
    for (const leave of [() => app.tap(en.edit.cancel), () => app.fireEvent(app.screen.getByText(en.edit.title), 'requestClose')]) {
      await app.tap(en.edit.title);
      await choose(app, 'Cycling');
      await leave();
      expect([typeOf(phone), app.screen.queryAllByRole('radio')]).toEqual(['walking', []]);
    }
  });

  it('says so when it cannot be stored, changes nothing, and can try again', async () => {
    const phone = phoneWith('road');
    const app = await launch(phone);
    await app.openActivity();
    phone.db.execSync("CREATE TRIGGER full BEFORE UPDATE ON runs BEGIN SELECT RAISE(ABORT, 'disk full'); END");
    await app.tap(en.edit.title);
    await choose(app, 'Cycling');
    await app.tap(en.edit.save);
    app.screen.getByText(en.edit.failed);
    expect(typeOf(phone)).toBe('road');
    app.screen.getByLabelText('Moving pace 3:20 /km');
    phone.db.execSync('DROP TRIGGER full');
    await app.tap(en.edit.save);
    expect([typeOf(phone), app.screen.queryByText(en.edit.failed)]).toEqual(['cycling', null]);
  });

  it('is in Dutch too, with km/u and a comma', async () => {
    const phone = phoneWith('cycling');
    phone.language = 'nl_NL';
    const app = await launch(phone);
    await app.fireEvent.press(app.screen.getByRole('button', { name: /^Fietsen, / }));
    await app.wait(0);
    app.screen.getByLabelText('Snelheid 18,0 km/u');
    app.screen.getByLabelText('Gemiddelde snelheid 18,0 km/u');
    await app.tap(nl.edit.title);
    expect(chosen(app)).toEqual(['Fietsen']);
  });
});

it('shares the new type after a change', async () => {
  const app = await launch(phoneWith('road'));
  await app.openActivity();
  await app.tap(en.edit.title);
  await choose(app, 'Cycling');
  await app.tap(en.edit.save);
  await app.tap(en.share.open);
  const names = app.screen.getAllByRole('switch').map(({ props }) => String(props.accessibilityLabel));
  expect(names).toContain('Moving time and speed');
  expect(names.filter((name) => /pace/.test(name))).toEqual([]);
});

/** Text in a drawing, which is not in the text of a page. */
const textIn = (node: unknown): string[] => {
  const { props, children } = node as { props: { content?: string }; children: unknown[] };
  return [...(props.content ? [props.content] : []), ...children.flatMap((child) => (typeof child === 'object' ? textIn(child) : [String(child)]))];
};

it('shows a swim in minutes per 100 metres, with splits of 500 metres, and never per kilometre', async () => {
  const phone = newPhone();
  const store = createSqlRunStore(phone.db);
  const at = T0 - 3_600_000;
  store.createRun(newRun({ id: 'run-0', type: 'swimming', startedAt: at }));
  // 1250 m at 2:00 per 100 m.
  for (let i = 0; i <= 1500; i++) store.appendFix('run-0', 0, { ...fixAt(0, i / 1.2), t: at + i * 1000 });
  store.finish('run-0', at + 1_500_000, { elapsedMs: 1_500_000, distanceM: 1250, pointCount: 1501 });
  const app = await launch(phone);
  await app.wait(1000);
  app.screen.getByRole('button', { name: /^Outdoor swimming, .* Swim, .* moving pace 2:00 per 100 metres$/ });
  await app.openActivity();
  for (const label of ['Moving pace 2:00 /100 m', 'Average pace 2:00 /100 m', 'm 500, Time 10:00, /100 m 2:00, Climb 0 m', 'm 1,000, Time 10:00, /100 m 2:00, Climb 0 m']) {
    app.screen.getByLabelText(label);
  }
  app.screen.getByLabelText(/^m 2(49|50) m, Time /);
  app.screen.getByText(en.charts.pace100);
  // The axis of the chart is per 100 m too: 2:00, and not 20:00.
  const axis = app.screen.getByLabelText(en.charts.paceAlt);
  expect(textIn(axis)).toContain('2:00');
  expect(textIn(axis).filter((text) => /^\d\d:/.test(text))).toEqual([]);
  expect(words(app)).not.toMatch(/\/km|km\/h|per kilometre|speed/i);
});

it('records another activity with km/h, and keeps the type after a restart', async () => {
  const phone = newPhone();
  let app = await launch(phone);
  await app.tap('Go');
  await choose(app, 'Other');
  await app.tap('Start');
  expect(phone.db.getAllSync('SELECT type FROM runs', [])).toEqual([{ type: 'other' }]);
  expect(createSqlRunStore(phone.db).lastType()).toBe('other');

  const stored = phoneWith('other');
  app = await launch(stored);
  await app.wait(1);
  expect(icons(app)).toEqual(['other']);
  app.screen.getByRole('button', { name: /^Other, Daylight Activity, .* 18\.0 kilometres per hour$/ });
  await app.openActivity();
  for (const label of ['Moving speed 18.0 km/h', 'Km 1, Time 3:20, Km/h 18.0, Climb 0 m']) app.screen.getByLabelText(label);
  await app.tap(en.edit.title);
  await choose(app, 'Walking');
  app.screen.getByDisplayValue('Daylight Walk');
  await app.tap(en.edit.save);
  expect(typeOf(stored)).toBe('walking');
});

it('calls another activity "Overig" in Dutch', async () => {
  const phone = phoneWith('other');
  phone.language = 'nl_NL';
  const app = await launch(phone);
  await app.fireEvent.press(app.screen.getByRole('button', { name: /^Overig, / }));
  await app.wait(0);
  await app.tap(nl.edit.title);
  expect(chosen(app)).toEqual(['Overig']);
});

it('has a rocket on the Go button', async () => {
  const app = await launch(newPhone());
  const paths = (node: unknown): string[] => {
    const { props, children } = node as { props: { d?: string }; children: unknown[] };
    return [...(props.d ? [props.d] : []), ...children.filter((child) => typeof child === 'object').flatMap(paths)];
  };
  // The body, a fin on each side, the window and the flame.
  expect(paths(app.button('Go'))).toEqual([expect.stringMatching(/^M9 15c-\.5-5 3-10\.5 11-11\.5/)]);
});

it('says that the type is always shared, without a switch for it', async () => {
  const app = await launch(phoneWith('cycling'));
  await app.openActivity();
  await app.tap(en.share.open);
  app.screen.getByText(/The type of activity is always there\./);
  const names = app.screen.getAllByRole('switch').map(({ props }) => props.accessibilityLabel);
  expect(names).toContain('Total time and average speed');
  expect(names.filter((name) => /pace|cycling|type/i.test(name))).toEqual([]);
});
