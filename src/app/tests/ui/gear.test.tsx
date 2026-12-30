import type { ActivityType } from '../../src/core/activityType';
import type { Gear } from '../../src/core/gear';
import { createSqlRunStore } from '../../src/data/sqlRunStore';
import en from '../../src/locales/en.json';
import nl from '../../src/locales/nl.json';
import { fixAt, newRun } from '../support/fixtures';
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

const text = en.gear;
type Store = ReturnType<typeof createSqlRunStore>;

/** `fill` puts the gear and the activities on the phone. They are already analysed. */
function phoneWith(fill: (store: Store, add: (n: number, type: ActivityType, gear: Gear | null, km?: number) => void) => void): { phone: Phone; store: Store } {
  const phone: Phone = jest.requireActual('../support/native').newPhone();
  const store = createSqlRunStore(phone.db);
  fill(store, (n, type, gear, km = 10) => {
    const startedAt = Date.UTC(2026, 11, n, 8);
    store.createRun(newRun({ id: `run-${n}`, type, startedAt, gear }));
    store.finish(`run-${n}`, startedAt + 60_000, { elapsedMs: 60_000, distanceM: km * 1000, pointCount: 0 });
    store.saveAnalysis(`run-${n}`, { distanceM: km * 1000, movingS: 60 });
  });
  return { phone, store };
}
const save = (store: Store, id: string, kind: Gear['kind'], name: string | null = null, startKm = 0) => store.saveGear({ id, kind, name, startKm }, 1);

async function start(phone: Phone) {
  const app = await launch(phone);
  const { screen } = app;
  const press = async (role: 'radio' | 'switch', name: string | RegExp) => {
    await app.fireEvent.press(screen.getByRole(role, { name }));
    await app.wait(0);
  };
  return Object.assign(app, {
    press,
    sees: (words: string) => screen.queryByText(words) !== null,
    /** The row with what is chosen. */
    chosen: () => String(screen.getByRole('button', { name: /^Gear: / }).props.accessibilityLabel).slice('Gear: '.length),
    /** In the list, which is on top of the types. */
    options: () => {
      const all = screen.getAllByRole('radio').map(({ props }) => String(props.accessibilityLabel));
      return all.slice(all.indexOf('None'));
    },
    choose: async (name: string) => {
      await app.tap(/^Gear: /);
      await press('radio', name);
    },
    type: (label: string, words: string) => app.fireEvent.changeText(screen.getByLabelText(label), words),
    openTotals: async () => {
      await app.tap(en.statistics.title);
      await app.tap(`${text.title}, ${en.statistics.gearHint}`);
    },
    openSettings: async () => {
      await app.tap(en.settings.title);
      await app.tap(/^Gear, /);
    },
    totals: () => screen.queryAllByRole('button', { name: / km, / }).map(({ props }) => String(props.accessibilityLabel)),
  });
}

describe('before the start', () => {
  it('adds the first gear and records with it', async () => {
    const { phone, store } = phoneWith(() => {});
    const app = await start(phone);
    await app.tap('Go');
    expect(app.chosen()).toBe('None');
    await app.tap(/^Gear: /);
    expect(app.options()).toEqual(['None']);
    await app.tap(text.add);
    await app.press('radio', 'Mountain bike');
    await app.type(text.name, ' Mud, bike ');
    await app.type(text.start, '3200');
    await app.tap(text.save);
    expect(app.chosen()).toBe('Mud bike');
    await app.tap('Start');
    await app.run(3);
    expect(app.screen.queryByRole('button', { name: /^Gear: / })).toBeNull();
    await app.tap('Pause');
    await app.hold();
    expect(store.listFinished()[0]!.gear).toMatchObject({ kind: 'mountainbike', name: 'Mud bike', startKm: 3200 });
    expect(app.screen.queryByLabelText('Gear: Mud bike')).not.toBeNull();
  });

  it('suggests the last gear of the type, and follows a change of type', async () => {
    const { phone } = phoneWith((store, add) => {
      add(1, 'cycling', save(store, 'b', 'bike', 'Blue'));
      add(2, 'road', save(store, 's', 'shoes'));
    });
    const app = await start(phone);
    await app.tap('Go');
    expect(app.chosen()).toBe('Shoes');
    await app.press('radio', 'Cycling');
    expect(app.chosen()).toBe('Blue');
    await app.press('radio', 'Walking');
    expect(app.chosen()).toBe('None');
    await app.choose('Blue, Bike');
    // The same type again changes nothing.
    await app.press('radio', 'Walking');
    expect(app.chosen()).toBe('Blue');
    await app.choose('None');
    expect(app.chosen()).toBe('None');
  });

  it('neither offers nor suggests hidden gear', async () => {
    const { phone } = phoneWith((store, add) => {
      add(1, 'road', save(store, 's', 'shoes'));
      save(store, 'b', 'bike');
      store.setGearHidden('s', true, 2);
    });
    const app = await start(phone);
    await app.tap('Go');
    expect(app.chosen()).toBe('None');
    await app.tap(/^Gear: /);
    expect(app.options()).toEqual(['None', 'Bike']);
  });
});

describe('editing an activity', () => {
  it('links gear only after saving, and shows it on the page but not in the list', async () => {
    const { phone, store } = phoneWith((of, add) => {
      save(of, 'b', 'racebike', 'Flash');
      add(1, 'road', null);
    });
    const app = await start(phone);
    await app.openActivity();
    await app.tap(en.edit.title);
    await app.choose('Flash, Road bike');
    expect(store.listFinished()[0]!.gear).toBeNull();
    await app.press('radio', 'Cycling');
    expect(app.chosen()).toBe('Flash');
    await app.tap(en.edit.save);
    expect(store.listFinished()[0]).toMatchObject({ type: 'cycling', gear: { id: 'b' } });
    expect(app.sees('Flash')).toBe(true);
    await app.back();
    expect([app.mode(), app.sees('Flash')]).toEqual(['idle', false]);
  });

  it('keeps hidden gear until something else is chosen', async () => {
    const { phone, store } = phoneWith((of, add) => {
      add(1, 'road', save(of, 's', 'shoes', 'Old'));
      of.setGearHidden('s', true, 2);
    });
    const app = await start(phone);
    await app.openActivity();
    expect(app.screen.queryByLabelText('Gear: Old')).not.toBeNull();
    await app.tap(en.edit.title);
    expect(app.chosen()).toBe('Old');
    await app.type(en.edit.name, 'Hills');
    await app.tap(en.edit.save);
    expect(store.listFinished()[0]).toMatchObject({ name: 'Hills', gear: { id: 's' } });
    await app.tap(en.edit.title);
    await app.choose('None');
    await app.tap(en.edit.save);
    expect(store.listFinished()[0]!.gear).toBeNull();
  });
});

it('shows a long name completely in the row with what is chosen', async () => {
  const name = 'Snelle blauwe hardloopschoenen';
  const { phone } = phoneWith((store, add) => add(1, 'road', save(store, 's', 'shoes', name)));
  const app = await start(phone);
  await app.tap('Go');
  // On a small phone it needs three lines, so the number of lines has no limit.
  expect(app.screen.getByText(name).props.numberOfLines).toBeUndefined();
});

describe('statistics', () => {
  it('has the total of each piece, the most kilometres first', async () => {
    const { phone } = phoneWith((store, add) => {
      const shoes = save(store, 's', 'shoes');
      add(1, 'road', shoes, 10.26);
      add(2, 'road', shoes, 5);
      add(3, 'cycling', save(store, 'b', 'racebike', 'Flash', 3200), 40);
      save(store, 'h', 'horse');
      save(store, 'x', 'buoy', 'Gone', 9000);
      store.setGearHidden('x', true, 2);
    });
    const app = await start(phone);
    await app.openTotals();
    expect(app.totals()).toEqual([
      'Flash, Road bike, 3,240.0 km, 1 activity', 'Shoes, 15.3 km, 2 activities', 'Horse, 0.0 km, No activities yet',
    ]);
    await app.back();
    expect(app.sees(en.statistics.distance)).toBe(true);
    await app.back();
    expect(app.mode()).toBe('idle');
  });

  it('explains what to do without gear, and when all of it is hidden', async () => {
    const { phone, store } = phoneWith(() => {});
    const app = await start(phone);
    await app.openTotals();
    expect(app.sees(text.empty)).toBe(true);
    await app.tap(text.add);
    await app.tap(text.save);
    expect([app.sees(text.empty), app.totals()]).toEqual([false, ['Shoes, 0.0 km, No activities yet']]);
    store.setGearHidden(store.listGear()[0]!.id, true, 2);
    await app.back();
    await app.tap(`${text.title}, ${en.statistics.gearHint}`);
    expect([app.sees(text.allHidden), app.totals()]).toEqual([true, []]);
  });

  it('changes gear, and refuses a wrong starting distance', async () => {
    const { phone, store } = phoneWith((of) => { save(of, 'b', 'bike', 'Blue', 5); });
    const app = await start(phone);
    await app.openTotals();
    await app.tap(/^Blue, /);
    await app.tap(en.statistics.edit);
    await app.type(text.start, '3.5');
    await app.tap(text.save);
    expect([app.sees(text.startWrong), store.listGear()[0]!.startKm]).toEqual([true, 5]);
    await app.type(text.start, '');
    await app.type(text.name, '');
    await app.tap(text.save);
    await app.back();
    expect(app.totals()).toEqual(['Bike, 0.0 km, No activities yet']);
  });

  it.each([[0, '“Blue” has no activities.'], [1, '“Blue” is removed from 1 activity. The activity itself stays.'],
    [2, '“Blue” is removed from 2 activities. The activities themselves stay.']])('says that %d activities lose the gear before deleting it', async (count, words) => {
    const { phone, store } = phoneWith((of, add) => {
      const bike = save(of, 'b', 'bike', 'Blue');
      for (let n = 1; n <= count; n++) add(n, 'cycling', bike);
    });
    const app = await start(phone);
    await app.openTotals();
    await app.tap(/^Blue, /);
    await app.tap(en.statistics.edit);
    await app.tap(text.delete);
    expect([app.sees(words), app.sees(text.deleteHint)]).toEqual([true, true]);
    await app.tap(text.cancel);
    expect(store.listGear()).toHaveLength(1);
    await app.tap(text.delete);
    await app.tap(text.delete);
    expect([app.sees(text.empty), store.listGear(), store.listFinished().map(({ gear }) => gear)]).toEqual([true, [], Array(count).fill(null)]);
  });
});

it('changes only the kind, and nothing after Cancel', async () => {
  const { phone, store } = phoneWith((of) => { save(of, 'b', 'bike', 'Blue', 5); });
  const app = await start(phone);
  await app.openTotals();
  await app.tap(/^Blue, /);
  await app.tap(en.statistics.edit);
  await app.press('radio', 'Horse');
  await app.type(text.name, 'Bella');
  await app.tap(text.cancel);
  expect(store.listGear()[0]).toMatchObject({ kind: 'bike', name: 'Blue' });
  await app.tap(en.statistics.edit);
  await app.press('radio', 'Horse');
  await app.tap(text.save);
  expect(store.listGear()[0]).toMatchObject({ kind: 'horse', name: 'Blue', startKm: 5 });
});

it('says what is chosen and shown for a screen reader', async () => {
  const { phone } = phoneWith((store, add) => {
    add(1, 'road', save(store, 'b', 'bike'));
    save(store, 's', 'shoes');
    store.setGearHidden('s', true, 2);
  });
  const app = await start(phone);
  const checked = (role: 'radio' | 'switch', name: string) => app.screen.getByRole(role, { name }).props.accessibilityState.checked as boolean;
  await app.tap('Go');
  await app.tap(/^Gear: /);
  expect([checked('radio', 'None'), checked('radio', 'Bike')]).toEqual([false, true]);
  await app.tap(text.cancel);
  await app.back();
  await app.openSettings();
  expect([checked('switch', 'Show Bike'), checked('switch', 'Show Shoes')]).toEqual([true, false]);
});

describe('files', () => {
  it.each([['Blue', 'en_US', 'Blue'], [null, 'en_US', 'Bike'], [null, 'nl_NL', 'Fiets']])('have the gear %s on a phone in %s as %s, in one GPX file and in an export', async (name, language, words) => {
    const phone = phoneWithRoute(name);
    phone.language = language;
    const { activity, backup } = language === 'nl_NL' ? nl : en;
    const app = await start(phone);
    const shared = () => phone.files.get(app.native.expoSharing.shareAsync.mock.calls.at(-1)![0])!.content;
    const keywords = `<keywords>${words}</keywords>`;
    await app.fireEvent.press(app.screen.getAllByRole('button', { name: / 2026 \d\d:\d\d, / })[0]!);
    await app.wait(0);
    await app.fromMenu(activity.download);
    expect(shared()).toContain(keywords);
    await app.back();
    await app.tap((language === 'nl_NL' ? nl : en).settings.title);
    await app.tap(/^Export, /);
    await app.fireEvent.press(app.screen.getByRole('switch', { name: backup.protect }));
    await app.tap(backup.make);
    await app.tap(/^(Share|Delen)$/);
    expect((JSON.parse(shared().slice(2)) as { entries: Record<string, string> }).entries['run-001.gpx']).toContain(keywords);
  });
});

it('works together with labels: in the edit window, on the page, in a GPX file and on a switch of its own', async () => {
  const phone = phoneWithRoute();
  const store = createSqlRunStore(phone.db);
  const app = await start(phone);
  await app.openActivity();
  await app.tap(en.edit.title);
  await app.fireEvent.press(app.screen.getByRole('checkbox', { name: en.labels.standard.race }));
  await app.tap(en.edit.save);
  expect(store.listFinished()[0]).toMatchObject({ labels: ['draf:race'], gear: { id: 'b' } });
  await app.tap(en.edit.title);
  await app.choose('None');
  await app.tap(en.edit.save);
  expect(store.listFinished()[0]).toMatchObject({ labels: ['draf:race'], gear: null });
  await app.tap(en.edit.title);
  await app.choose('Blue, Bike');
  await app.tap(en.edit.save);
  await app.fromMenu(en.activity.download);
  expect(phone.files.get(app.native.expoSharing.shareAsync.mock.calls.at(-1)![0])!.content).toContain('<keywords>Race, Blue</keywords>');
  await app.tap(en.share.open);
  const parts = app.screen.getAllByRole('switch').map(({ props }) => String(props.accessibilityLabel));
  expect(parts.slice(parts.indexOf(en.share.parts.gear), parts.indexOf(en.share.parts.gear) + 2)).toEqual([en.share.parts.gear, en.share.parts.labels]);
});

describe('the settings', () => {
  it('hides and shows each piece, and counts them', async () => {
    const { phone, store } = phoneWith((of) => {
      save(of, 'b', 'bike', 'Blue');
      save(of, 's', 'shoes');
    });
    const app = await start(phone);
    await app.openSettings();
    await app.press('switch', 'Show Blue');
    expect(store.listGear().map(({ id, isHidden }) => [id, isHidden])).toEqual([['s', false], ['b', true]]);
    // Hidden gear can still be changed.
    await app.tap('Blue, Bike');
    await app.type(text.name, 'Sky');
    await app.tap(text.save);
    expect(store.listGear()[1]).toMatchObject({ name: 'Sky', isHidden: true });
    await app.back();
    expect(app.screen.queryByRole('button', { name: 'Gear, 1 shown, 1 hidden' })).not.toBeNull();
    await app.tap(/^Gear, /);
    await app.press('switch', 'Show Sky');
    await app.back();
    expect(app.screen.queryByRole('button', { name: 'Gear, 2 shown' })).not.toBeNull();
  });

  it('tells when a change cannot be saved', async () => {
    const { phone } = phoneWith((of) => { save(of, 'b', 'bike'); });
    const app = await start(phone);
    await app.openSettings();
    phone.db.execSync("CREATE TRIGGER full BEFORE UPDATE ON gear BEGIN SELECT RAISE(ABORT, 'disk full'); END");
    await app.press('switch', 'Show Bike');
    expect(app.sees(en.settings.saveFailed)).toBe(true);
    await app.tap('Bike');
    await app.type(text.name, 'X');
    await app.tap(text.save);
    expect(app.screen.queryAllByText(en.settings.saveFailed)).toHaveLength(2);
  });
});

/** With a route, so that the activity has a link to the settings. */
function phoneWithRoute(name: string | null = 'Blue') {
  const { phone, store } = phoneWith(() => {});
  store.createRun(newRun({ id: 'r', gear: save(store, 'b', 'bike', name) }));
  for (let i = 0; i < 1200; i++) store.appendFix('r', 0, fixAt(i * 1000, i * 3));
  store.finish('r', newRun().startedAt + 1_200_000, { elapsedMs: 1_200_000, distanceM: 3600, pointCount: 1200 });
  return phone;
}

it('updates the open activity and the choice before the start after gear was changed in the settings', async () => {
  const app = await start(phoneWithRoute());
  const visit = async (change: () => Promise<void>) => {
    await app.fireEvent.press(app.screen.getByRole('link', { name: en.route.settings }));
    await app.wait(0);
    await app.tap(/^Gear, /);
    await change();
    await app.back();
    await app.back();
  };
  await app.openActivity();
  await visit(async () => {
    await app.tap('Blue, Bike');
    await app.type(text.name, 'Sky');
    await app.tap(text.save);
  });
  expect(app.screen.queryByLabelText('Gear: Sky')).not.toBeNull();
  await app.back();
  await app.tap('Go');
  expect(app.chosen()).toBe('Sky');
  await visit(() => app.press('switch', 'Show Sky'));
  expect(app.chosen()).toBe('None');
});

describe('sharing', () => {
  const part = (app: Awaited<ReturnType<typeof start>>) => app.screen.queryByRole('switch', { name: en.share.parts.gear });

  it('has a switch that is on at first', async () => {
    const app = await start(phoneWithRoute());
    await app.openActivity();
    await app.tap(en.share.open);
    expect(part(app)!.props.accessibilityState).toMatchObject({ checked: true });
    await app.press('switch', en.share.parts.gear);
    expect(part(app)!.props.accessibilityState).toMatchObject({ checked: false });
  });

  it('has no switch without gear', async () => {
    const phone = phoneWithRoute();
    createSqlRunStore(phone.db).deleteGear('b', 2);
    const app = await start(phone);
    await app.openActivity();
    await app.tap(en.share.open);
    expect([part(app), app.screen.queryByRole('switch', { name: en.share.parts.name }) !== null]).toEqual([null, true]);
  });
});

it('is in Dutch too', async () => {
  const { phone } = phoneWith((store) => { save(store, 'm', 'mountainbike', 'Modder', 1200); });
  phone.language = 'nl_NL';
  const app = await start(phone);
  await app.tap(nl.statistics.title);
  await app.tap('Uitrusting, Kilometers per uitrusting');
  expect(app.totals()).toEqual(['Modder, Mountainbike, 1.200,0 km, Nog geen activiteiten']);
});
