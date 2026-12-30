import { createSqlRunStore } from '../../src/data/sqlRunStore';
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
const text = en.labels;
const { race, recovery } = text.standard;

/** run-1 is the newest. */
function phoneWith(...labels: string[][]): Phone {
  const phone: Phone = jest.requireActual('../support/native').newPhone();
  const store = createSqlRunStore(phone.db);
  labels.forEach((of, n) => {
    const id = `run-${n + 1}`;
    const at = T0 - (n + 1) * 3_600_000;
    store.createRun(newRun({ id, startedAt: at }));
    for (let i = 0; i <= 100; i++) store.appendFix(id, 0, { ...fixAt(0, i * 3), t: at + i * 1000 });
    store.finish(id, at + 100_000, { elapsedMs: 100_000, distanceM: 300, pointCount: 101 });
    store.editRun(id, { type: 'road', name: `Name ${n + 1}`, description: null, labels: of, gear: null }, null, T0, of);
  });
  return phone;
}
const storeOf = (phone: Phone) => createSqlRunStore(phone.db);
const labelsOf = (phone: Phone, id = 'run-1') => storeOf(phone).loadRun(id)!.run.labels;
const sees = (app: App, words: string | RegExp) => app.screen.queryByText(words) !== null;
const boxes = (app: App) => app.screen.getAllByRole('checkbox').map(({ props }) =>
  `${props.accessibilityLabel}${props.accessibilityState.checked ? ' on' : ''}${props.accessibilityState.disabled ? ' disabled' : ''}`);
const toggle = async (app: App, name: string) => { await app.fireEvent.press(app.screen.getByRole('checkbox', { name })); };
const type = async (app: App, words: string) => { await app.fireEvent.changeText(app.screen.getByLabelText(text.new, { exact: true }), words); };
const edit = async (app: App) => {
  await app.openActivity();
  await app.tap(en.edit.title);
};
const manage = async (app: App) => {
  await app.tap(en.settings.title);
  await app.tap(/^Labels, /);
};
const rowNames = (app: App) => app.screen.getAllByRole('switch').map(({ props }) => [props.accessibilityLabel, props.accessibilityState.checked]);
const confirming = (app: App) => app.screen.queryByRole('header', { name: text.deleteTitle }) !== null;

describe('editing an activity', () => {
  it('chooses labels, which are then on the page but not in the list, also for a screen reader', async () => {
    const phone = phoneWith([], []);
    const app = await launch(phone);
    await edit(app);
    expect(boxes(app)).toEqual([race, recovery]);
    await toggle(app, recovery);
    await toggle(app, race);
    await app.tap(en.edit.save);
    expect(labelsOf(phone)).toEqual(['draf:race', 'draf:recovery']);
    expect(app.screen.getByLabelText('labels: Race, Recovery').props.accessible).toBe(true);
    await app.back();
    app.button(/Name 1/);
    expect([race, recovery].map((name) => app.screen.queryByText(name, { includeHiddenElements: true }))).toEqual([null, null]);
    expect(app.screen.queryByLabelText(/Race|Recovery|labels/, { includeHiddenElements: true })).toBeNull();
  });

  it('makes a label that is there for other activities, also after a restart', async () => {
    const phone = phoneWith([], []);
    let app = await launch(phone);
    await edit(app);
    await app.tap(text.new);
    expect(app.button(text.add).props.accessibilityState.disabled).toBe(true);
    await type(app, ' long  run ');
    await app.tap(text.add);
    expect(boxes(app)).toEqual([race, recovery, 'long run on']);
    expect(storeOf(phone).listLabels()).toHaveLength(2);
    await app.tap(en.edit.save);
    app = await launch(phone);
    await app.openActivity(1);
    await app.tap(en.edit.title);
    expect(boxes(app)).toEqual([race, recovery, 'long run']);
  });

  it.each(['RACE', 'wedstrijd'])('chooses the label that exists when the runner types %s', async (words) => {
    const phone = phoneWith([]);
    const app = await launch(phone);
    await edit(app);
    await app.tap(text.new);
    await type(app, words);
    await app.tap(text.add);
    expect(boxes(app)).toEqual([`${race} on`, recovery]);
  });

  it('also saves a label for which the runner did not press Add', async () => {
    const phone = phoneWith([]);
    const app = await launch(phone);
    await edit(app);
    await app.tap(text.new);
    await type(app, 'Long run');
    await app.tap(en.edit.save);
    expect(labelsOf(phone)).toEqual(['Long run']);
  });

  it('takes at most three', async () => {
    const app = await launch(phoneWith(['draf:race', 'draf:recovery', 'Alps'], ['Hills']));
    await edit(app);
    expect(boxes(app)).toEqual([`${race} on`, `${recovery} on`, 'Alps on', 'Hills disabled']);
    expect([sees(app, 'You can choose at most 3 labels.'), app.button(text.new).props.accessibilityState.disabled]).toEqual([true, true]);
    await toggle(app, 'Alps');
    expect(boxes(app)).toEqual([`${race} on`, `${recovery} on`, 'Alps', 'Hills']);
    expect(app.button(text.new).props.accessibilityState.disabled).toBe(false);
  });

  it('makes the third label, while the others can still be chosen', async () => {
    const phone = phoneWith(['Alps', 'Hills']);
    const app = await launch(phone);
    await edit(app);
    await app.tap(text.new);
    await type(app, 'L');
    await type(app, 'Long run');
    expect(boxes(app)).toEqual([race, recovery, 'Alps on', 'Hills on']);
    await app.tap(text.add);
    await app.tap(en.edit.save);
    expect(labelsOf(phone)).toEqual(['Alps', 'Hills', 'Long run']);
  });

  it('keeps typed text in sight when a third label is chosen instead, and never saves four', async () => {
    const phone = phoneWith(['Alps', 'Hills']);
    const app = await launch(phone);
    await edit(app);
    await app.tap(text.new);
    await type(app, 'Long run');
    await toggle(app, race);
    app.screen.getByDisplayValue('Long run');
    expect([sees(app, 'You can choose at most 3 labels.'), app.button(text.add).props.accessibilityState.disabled]).toEqual([true, true]);
    await app.tap(en.edit.save);
    expect([labelsOf(phone), storeOf(phone).listLabels().length]).toEqual([['draf:race', 'Alps', 'Hills'], 4]);
  });

  it('has no field for a new label once there are three', async () => {
    const phone = phoneWith(['Alps', 'Hills']);
    const app = await launch(phone);
    await edit(app);
    await app.tap(text.new);
    await toggle(app, race);
    expect(app.screen.queryByRole('button', { name: text.add })).toBeNull();
    expect(app.button(text.new).props.accessibilityState.disabled).toBe(true);
    await app.tap(en.edit.save);
    expect(labelsOf(phone)).toEqual(['draf:race', 'Alps', 'Hills']);
  });

  it('keeps a label that was made and turned off again', async () => {
    const phone = phoneWith([]);
    const app = await launch(phone);
    await edit(app);
    await app.tap(text.new);
    await type(app, 'Long run');
    await app.tap(text.add);
    await toggle(app, 'Long run');
    await app.tap(en.edit.save);
    expect([labelsOf(phone), storeOf(phone).listLabels()[2]]).toEqual([[], { label: 'Long run', isHidden: false, count: 0 }]);
  });

  it('saves nothing after Cancel', async () => {
    const phone = phoneWith(['draf:race']);
    const app = await launch(phone);
    await edit(app);
    await toggle(app, race);
    await app.tap(text.new);
    await type(app, 'Long run');
    await app.tap(text.add);
    await app.tap(en.edit.cancel);
    expect([labelsOf(phone), storeOf(phone).listLabels().length]).toEqual([['draf:race'], 2]);
  });

  it('says when it cannot be stored, and keeps what was chosen', async () => {
    const phone = phoneWith([]);
    const app = await launch(phone);
    await edit(app);
    await toggle(app, race);
    phone.db.execSync("CREATE TRIGGER full BEFORE INSERT ON run_labels BEGIN SELECT RAISE(ABORT, 'disk full'); END");
    await app.tap(en.edit.save);
    expect([sees(app, en.edit.failed), boxes(app)[0], labelsOf(phone)]).toEqual([true, `${race} on`, []]);
  });

  it('does not offer a hidden label, except to an activity that has it', async () => {
    const phone = phoneWith([], ['draf:race']);
    storeOf(phone).setLabelHidden('draf:race', true);
    const app = await launch(phone);
    await edit(app);
    expect(boxes(app)).toEqual([recovery]);
    await app.tap(en.edit.cancel);
    await app.back();
    await app.openActivity(1);
    await app.tap(en.edit.title);
    expect(boxes(app)).toEqual([`${race} on`, recovery]);
    await toggle(app, recovery);
    await app.tap(en.edit.save);
    expect(storeOf(phone).listLabels()[0]).toEqual({ label: 'draf:race', isHidden: true, count: 1 });
  });

  it('shows a hidden label again when it is typed', async () => {
    const phone = phoneWith([]);
    storeOf(phone).setLabelHidden('draf:race', true);
    const app = await launch(phone);
    await edit(app);
    await app.tap(text.new);
    await type(app, 'race');
    await app.tap(en.edit.save);
    expect(storeOf(phone).listLabels()[0]).toEqual({ label: 'draf:race', isHidden: false, count: 1 });
  });
});

describe('managing labels in the settings', () => {
  it('hides and shows a label, and says how many activities have it', async () => {
    const phone = phoneWith(['draf:race', 'Alps'], ['draf:race']);
    let app = await launch(phone);
    await manage(app);
    expect(rowNames(app)).toEqual([['Show Race, On 2 activities', true], ['Show Recovery, On no activity', true], ['Show Alps, On 1 activity', true]]);
    await app.fireEvent.press(app.screen.getByRole('switch', { name: /Race/ }));
    expect(rowNames(app)[0]).toEqual(['Show Race, On 2 activities, hidden', false]);
    await app.back();
    app.button('Labels, 3 labels, 1 hidden');
    app = await launch(phone);
    // It stays on the activities.
    await app.openActivity();
    app.screen.getByText(race);
    await app.back();
    await manage(app);
    await app.fireEvent.press(app.screen.getByRole('switch', { name: /Race/ }));
    expect(rowNames(app)[0]![1]).toBe(true);
  });

  it('deletes a label from all activities, only after the runner confirms', async () => {
    const phone = phoneWith(['draf:race', 'Alps'], ['draf:race']);
    const app = await launch(phone);
    await manage(app);
    await app.tap('Delete Race');
    expect([confirming(app), sees(app, /“Race” is removed from 2 activities/)]).toEqual([true, true]);
    await app.tap(text.cancel);
    expect([confirming(app), labelsOf(phone, 'run-2')]).toEqual([false, ['draf:race']]);
    await app.tap('Delete Race');
    await app.tap(text.deleteConfirm);
    expect([confirming(app), rowNames(app).length, labelsOf(phone), labelsOf(phone, 'run-2')]).toEqual([false, 2, ['Alps'], []]);
    await app.back();
    await app.back();
    await app.openActivity();
    expect([sees(app, race), sees(app, 'Alps')]).toEqual([false, true]);
  });

  it('is up to date in an activity from which the settings were opened', async () => {
    const app = await launch(phoneWith(['draf:race', 'Alps']));
    await app.openActivity();
    await app.fireEvent.press(app.screen.getByRole('link', { name: en.route.settings }));
    await app.wait(0);
    await app.tap(/^Labels, /);
    await app.tap('Delete Race');
    await app.tap(text.deleteConfirm);
    await app.back();
    await app.back();
    expect([app.mode(), sees(app, race), sees(app, 'Alps')]).toEqual(['activity', false, true]);
  });

  it('makes a label, and brings a deleted standard one back', async () => {
    const phone = phoneWith([]);
    const app = await launch(phone);
    await manage(app);
    for (const name of [race, recovery]) {
      await app.tap(`Delete ${name}`);
      await app.tap(text.deleteConfirm);
    }
    expect(app.screen.queryAllByRole('switch')).toEqual([]);
    for (const words of ['Alps', 'Herstel']) {
      await app.tap(text.new);
      await type(app, words);
      await app.tap(text.add);
    }
    expect(rowNames(app).map(([name]) => name)).toEqual(['Show Recovery, On no activity', 'Show Alps, On no activity']);
  });

  it('says when a change cannot be stored, and shows what is true', async () => {
    const phone = phoneWith(['draf:race']);
    const app = await launch(phone);
    await manage(app);
    phone.db.execSync("CREATE TRIGGER full BEFORE DELETE ON labels BEGIN SELECT RAISE(ABORT, 'disk full'); END");
    await app.tap('Delete Race');
    await app.tap(text.deleteConfirm);
    expect([sees(app, en.settings.saveFailed), rowNames(app).length, labelsOf(phone)]).toEqual([true, 2, ['draf:race']]);
  });
});

it('shows the standard labels in the language of the app, and those of the runner as they were typed', async () => {
  const app = await launch({ ...phoneWith(['draf:race', 'Alps']), language: 'nl_NL' });
  await app.openActivity();
  app.screen.getByText(nl.labels.standard.race);
  app.screen.getByText('Alps');
  expect(sees(app, race)).toBe(false);
});
