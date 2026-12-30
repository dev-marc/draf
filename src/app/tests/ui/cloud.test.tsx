import type * as ReactNative from 'react-native';
import { createSqlRunStore } from '../../src/data/sqlRunStore';
import en from '../../src/locales/en.json';
import { FakeCloud } from '../support/cloud';
import { fetchFrom } from '../support/cloudFetch';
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
jest.mock('../../src/platform/autofill', () => require('../support/native').drafAutofill);
jest.mock('@maplibre/maplibre-react-native', () => require('../support/native').mapLibre());

const text = en.cloud;
const DAY = 86_400_000;
const SHOWN = /^[A-Z2-9]{5}-[A-Z2-9]{5}-\s/;
let cloud: FakeCloud;

beforeEach(() => {
  jest.useFakeTimers({ now: T0 });
  cloud = new FakeCloud();
});
afterEach(async () => {
  await closeApp();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

function phoneWith(runs: number): Phone {
  const phone: Phone = jest.requireActual('../support/native').newPhone();
  const store = createSqlRunStore(phone.db);
  for (let n = 1; n <= runs; n++) {
    const at = T0 - n * 3_600_000;
    store.createRun(newRun({ id: `run-${n}`, startedAt: at }));
    [0, 1, 2].forEach((i) => store.appendFix(`run-${n}`, 0, { ...fixAt(0, i * 5), t: at + 1000 + i * 1000 }));
    store.finish(`run-${n}`, at + 60_000, { elapsedMs: 60_000, distanceM: 10, pointCount: 3 });
  }
  return phone;
}
const runIds = (phone: Phone) => phone.db.getAllSync<{ id: string }>('SELECT id FROM runs ORDER BY id', []).map(({ id }) => id);

async function start(phone: Phone) {
  const app = await launch(phone, { fetch: fetchFrom(cloud) });
  const RN: typeof ReactNative = require('react-native');
  const { screen } = app;
  const last = async (name: string) => {
    await app.fireEvent.press(screen.getAllByRole('button', { name }).at(-1)!);
    await app.wait(0);
  };
  const type = (label: string, words: string) => app.fireEvent.changeText(screen.getByLabelText(label), words);
  /** From the page with the new password until the backup is on. */
  const confirm = async (): Promise<string> => {
    const password = (screen.getByText(SHOWN).props.children as string).replaceAll('\n', '');
    await app.tap(en.password.saved);
    await type(text.passwordTitle, password);
    await app.tap(en.password.continue);
    await app.wait(100);
    return password;
  };
  /** Past the risks, to the new password or to restoring. */
  const accept = async () => {
    await app.fireEvent.press(screen.getByRole('checkbox', { name: text.accept }));
    await app.tap(en.password.continue);
  };
  const openCloud = async () => { await app.tap(en.settings.title); await app.tap(new RegExp(`^${text.title}, `)); };
  return Object.assign(app, {
    last, type, confirm, accept, openCloud,
    sees: (words: string | RegExp) => screen.queryByText(words) !== null,
    has: (name: string) => screen.queryByRole('button', { name }) !== null,
    row: (status: string) => screen.queryByRole('button', { name: `${text.title}, ${status}` }) !== null,
    reopen: async () => { await app.appState('background'); await app.appState('active'); await app.wait(100); },
    setUp: async () => { await openCloud(); await app.tap(text.setUp); await accept(); return confirm(); },
    restore: async (password: string) => { await type(text.restoreLabel, password); await app.tap(text.start); await app.wait(100); },
    pressBack: () => app.report(() => RN.DeviceEventEmitter.emit('hardwareBackPress')),
  });
}

it('is off at first, contacts nobody, and explains itself', async () => {
  const app = await start(phoneWith(2));
  await app.tap(en.settings.title);
  expect(app.row(text.off)).toBe(true);
  await app.tap(new RegExp(`^${text.title}, `));
  expect([app.sees(text.introTitle), app.sees(text.intro), app.has(text.setUp), app.has(text.restore)]).toEqual([true, true, true, true]);
  await app.reopen();
  expect(cloud.requests).toEqual([]);
  await app.back();
  expect(app.sees(en.settings.language)).toBe(true);
});

it('goes online only after the runner showed to have the password, with all runs and nothing readable', async () => {
  const phone = phoneWith(2);
  const app = await start(phone);
  await app.openCloud();
  await app.tap(text.setUp);
  await app.accept();
  await app.tap(en.password.copy);
  const password = phone.clipboard!.text;
  expect(phone.clipboard!.isSensitive).toBe(true);
  await app.tap(en.password.saved);
  await app.type(text.passwordTitle, password.slice(-5));
  await app.tap(en.password.continue);
  expect(app.sees(en.restore.wrong)).toBe(true);
  expect([cloud.requests, phone.autofill]).toEqual([[], []]);
  await app.pressBack();
  await app.confirm();
  expect(phone.autofill).toEqual([
    { action: 'cancel', fields: ['username: Draf backup', `password: ${password.slice(-5)}`] },
    { action: 'commit', fields: ['username: Draf backup', `password: ${password}`] },
  ]);

  expect([app.sees(text.complete), app.has(text.tryNow)]).toEqual([true, false]);
  expect(cloud.files(cloud.only).size).toBe(2);
  const sent = JSON.stringify(cloud.requests);
  for (const secret of [password, password.replaceAll('-', ''), 'run-1', 'segments']) expect(sent).not.toContain(secret);
  await app.back();
  expect(app.row('Last backup: 23 December 2026')).toBe(true);
});

it('says what the risks are, and goes on only after the runner accepted them', async () => {
  const app = await start(phoneWith(1));
  await app.openCloud();
  const box = () => app.screen.getByRole('checkbox', { name: text.accept });
  const isOff = () => app.button(en.password.continue).props.accessibilityState.disabled === true;
  for (const [open, next] of [[text.setUp, () => app.sees(SHOWN)], [text.restore, () => app.screen.queryByLabelText(text.restoreLabel) !== null]] as const) {
    await app.tap(open);
    const { hacking, loss, password } = text.risks;
    expect([hacking, loss, password].map(app.sees)).toEqual([true, true, true]);
    expect([box().props.accessibilityState.checked, isOff()]).toEqual([false, true]);
    await app.tap(en.password.continue);
    expect([next(), app.sees(text.risksTitle)]).toEqual([false, true]);
    await app.fireEvent.press(box());
    expect([box().props.accessibilityState.checked, isOff()]).toEqual([true, false]);
    await app.fireEvent.press(box());
    expect(isOff()).toBe(true);

    // Accepted, but not gone on: the next time it is asked again.
    await app.fireEvent.press(box());
    await app.pressBack();
    expect(app.has(text.setUp)).toBe(true);
    await app.tap(open);
    expect(isOff()).toBe(true);
    await app.accept();
    expect(next()).toBe(true);
    await app.pressBack();
  }
  expect(cloud.requests).toEqual([]);
});

it('uploads a run right after stopping, and not while running', async () => {
  const app = await start(phoneWith(1));
  await app.setUp();
  await app.pressBack();
  await app.pressBack();
  cloud.requests.length = 0;
  await app.go();
  await app.run(5);
  await app.reopen();
  await app.tap('Pause');
  expect(cloud.requests).toEqual([]);
  await app.hold();
  await app.wait(100);
  expect(cloud.files(cloud.only).size).toBe(2);
});

it('stops an upload when a run starts', async () => {
  const app = await start(phoneWith(1));
  await app.setUp();
  await app.pressBack();
  await app.pressBack();
  const signals: AbortSignal[] = [];
  globalThis.fetch = ((_: string, { signal }: { signal: AbortSignal }) => new Promise((_resolve, reject) => {
    signals.push(signal);
    signal.addEventListener('abort', () => reject(new Error('aborted')));
  })) as never;
  jest.setSystemTime(Date.now() + 2 * DAY);
  await app.reopen();
  expect(signals.map(({ aborted }) => aborted)).toEqual([false]);
  await app.go();
  expect(signals.map(({ aborted }) => aborted)).toEqual([true]);
});

it('uploads what is waiting when Draf is started again', async () => {
  const phone = phoneWith(2);
  const app = await start(phone);
  cloud.before = (method) => { if (method === 'add') cloud.mode = 'offline'; };
  await app.setUp();
  expect(cloud.files(cloud.only).size).toBe(0);
  cloud.before = null;
  cloud.mode = 'ok';
  await (await start(phone)).wait(100);
  expect(cloud.files(cloud.only).size).toBe(2);
});

it('uploads an activity again right after its type was changed', async () => {
  const app = await start(phoneWith(1));
  await app.setUp();
  while (!app.screen.queryAllByRole('button', { name: ACTIVITY }).length) await app.back();
  const before = cloud.methods().length;
  await app.openActivity();
  await app.tap(en.edit.title);
  await app.fireEvent.press(app.screen.getByRole('radio', { name: en.type.cycling }));
  await app.tap(en.edit.save);
  await app.wait(100);
  expect(cloud.methods().slice(before)).toEqual(['remove', 'add']);
});

it('uploads an activity again right after its end was trimmed, and says so before', async () => {
  const app = await start(phoneWith(1));
  await app.setUp();
  while (!app.screen.queryAllByRole('button', { name: ACTIVITY }).length) await app.back();
  const before = cloud.methods().length;
  await app.openActivity();
  await app.fromMenu(en.trim.title);
  await app.tap(en.trim.earlier);
  await app.tap(en.trim.action);
  expect(app.sees(en.trim.cloud)).toBe(true);
  await app.fireEvent.press(app.screen.getAllByRole('button', { name: en.trim.action }).at(-1)!);
  await app.wait(100);
  expect(cloud.methods().slice(before)).toEqual(['remove', 'add']);
});

it('is not confused when the answer to an upload got lost', async () => {
  const app = await start(phoneWith(2));
  cloud.before = (method) => { if (method === 'add') cloud.mode = 'answerLost'; };
  await app.setUp();
  expect([cloud.files(cloud.only).size, app.sees(text.again.replace('{{count}}', '2'))]).toEqual([1, true]);
  cloud.before = null;
  cloud.mode = 'ok';
  await app.tap(text.tryNow);
  await app.wait(100);
  expect([cloud.files(cloud.only).size, app.sees(text.complete)]).toEqual([2, true]);
});

it('says how many runs are waiting, and tries again', async () => {
  const app = await start(phoneWith(2));
  cloud.before = (method) => { if (method === 'add') cloud.mode = 'offline'; };
  await app.setUp();
  expect([app.sees(text.again.replace('{{count}}', '2')), app.sees(text.complete)]).toEqual([true, false]);
  cloud.before = null;
  await app.tap(text.tryNow);
  await app.wait(100);
  expect(app.sees(text.again.replace('{{count}}', '2'))).toBe(true);
  cloud.mode = 'ok';
  await app.tap(text.tryNow);
  await app.wait(100);
  expect([app.sees(text.complete), app.has(text.tryNow)]).toEqual([true, false]);
});

it.each([['full', text.full], ['off', text.refused]] as const)('explains why runs wait when the server answers "%s"', async (mode, words) => {
  const app = await start(phoneWith(1));
  cloud.before = (method) => { if (method === 'add') cloud.mode = mode; };
  await app.setUp();
  expect([app.sees(words), app.sees(text.againOne)]).toEqual([true, true]);
});

it('gets the runs back on a new phone, and goes on with the same backup', async () => {
  const old = await start(phoneWith(3));
  const password = await old.setUp();
  const phone = phoneWith(0);
  const app = await start(phone);
  await app.openCloud();
  await app.tap(text.restore);
  await app.accept();
  await app.restore('AAAAA-AAAAA-AAAAA-AAAAA-AAAAA');
  expect(app.sees(text.notFound)).toBe(true);
  // Like the export, it forgives small letters and missing dashes.
  await app.restore(password.toLowerCase().replaceAll('-', ' '));
  expect([app.sees(en.restore.done), app.screen.queryByLabelText(`${en.restore.added} 3`) !== null]).toEqual([true, true]);
  expect(runIds(phone)).toEqual(['run-1', 'run-2', 'run-3']);
  await app.tap(en.restore.toList);
  await app.go();
  await app.run(3);
  await app.tap('Pause');
  await app.hold();
  await app.wait(100);
  expect(cloud.files(cloud.only).size).toBe(4);
});

it('keeps what was typed when restoring fails, and says why', async () => {
  const old = await start(phoneWith(1));
  const password = await old.setUp();
  const app = await start(phoneWith(0));
  await app.openCloud();
  await app.tap(text.restore);
  await app.accept();
  cloud.mode = 'offline';
  await app.restore(password);
  expect(app.sees(text.offline)).toBe(true);
  cloud.mode = 'ok';
  await app.tap(text.start);
  await app.wait(100);
  expect(app.sees(en.restore.done)).toBe(true);
});

it('lets a password manager save a typed password only after it opened the backup', async () => {
  const password = await (await start(phoneWith(1))).setUp();
  const phone = phoneWith(0);
  const app = await start(phone);
  await app.openCloud();
  await app.tap(text.restore);
  await app.accept();
  await app.restore('ABCDE-FGHJK-LMNPQ-RSTUV-WXYZ2');
  expect([app.sees(text.notFound), phone.autofill]).toEqual([true, []]);
  await app.type(en.password.nameOptional, 'Draf backup');
  await app.restore(password);
  expect(app.sees(en.restore.done)).toBe(true);
  expect(phone.autofill).toEqual([{ action: 'commit', fields: ['username: Draf backup', `password: ${password}`] }]);
});

it('keeps the fields as they are while the backup is turned on', async () => {
  const phone = phoneWith(1);
  const app = await start(phone);
  await app.openCloud();
  await app.tap(text.setUp);
  await app.accept();
  const password = (app.screen.getByText(SHOWN).props.children as string).replaceAll('\n', '');
  await app.tap(en.password.saved);
  await app.type(text.passwordTitle, password);
  const { cloud: ofPhone } = require('../../src/platform/cloud');
  let done = () => {};
  jest.spyOn(ofPhone, 'setUp').mockReturnValue(new Promise<void>((resolve) => { done = resolve; }));
  await app.tap(en.password.continue);
  await app.type(text.passwordTitle, 'CHANGED');
  await app.fireEvent(app.screen.getByLabelText(text.passwordTitle), 'submitEditing');
  expect([app.sees(en.restore.wrong), phone.autofill]).toEqual([false, []]);
  done();
  await app.wait(0);
  expect(phone.autofill).toEqual([{ action: 'commit', fields: ['username: Draf backup', `password: ${password}`] }]);
});

it('lets the password of a backup without activities be saved too', async () => {
  const password = await (await start(phoneWith(0))).setUp();
  const phone = phoneWith(0);
  const app = await start(phone);
  await app.openCloud();
  await app.tap(text.restore);
  await app.accept();
  await app.restore(password);
  expect([app.sees(en.restore.done), phone.autofill.map(({ action }) => action)]).toEqual([true, ['commit']]);
});

it('shows that it is busy while the password is checked, and lets nothing be saved after leaving', async () => {
  const phone = phoneWith(0);
  const app = await start(phone);
  await app.openCloud();
  await app.tap(text.restore);
  await app.accept();
  await app.type(text.restoreLabel, 'WRONG');
  let answer = () => {};
  const { cloud: ofPhone } = require('../../src/platform/cloud');
  jest.spyOn(ofPhone, 'restore').mockReturnValue(new Promise((_, reject) => { answer = () => reject(new Error()); }));
  await app.tap(text.start);
  await app.type(text.restoreLabel, 'CHANGED');
  expect(app.button(text.restoring).props.accessibilityState).toMatchObject({ disabled: true });
  answer();
  await app.wait(0);
  expect([app.sees(text.unavailable), app.has(text.start), phone.autofill]).toEqual([true, true, []]);
  await app.pressBack();
  expect(phone.autofill).toEqual([{ action: 'cancel', fields: ['username: ', 'password: WRONG'] }]);
});

it('makes a new password: everything goes to a new backup, and the old one is closed', async () => {
  const phone = phoneWith(2);
  const app = await start(phone);
  await app.setUp();
  const old = cloud.only;
  await app.tap(text.renew);
  await app.confirm();
  await app.wait(100);
  expect(app.sees(text.complete)).toBe(true);
  const [first, second] = [...cloud.backups].map(([id, { closed, files }]) => [id === old, closed, files.size]);
  expect([first, second]).toEqual([[true, true, 0], [false, false, 2]]);
});

it('turns off after confirming, and stays on when the server cannot be reached', async () => {
  const phone = phoneWith(2);
  const app = await start(phone);
  await app.setUp();
  await app.tap(text.turnOff);
  expect(app.sees(text.offAskText)).toBe(true);
  await app.tap(text.cancel);
  expect(cloud.backups.get(cloud.only)!.closed).toBe(false);

  cloud.mode = 'offline';
  await app.tap(text.turnOff);
  await app.last(text.offConfirm);
  expect([app.sees(text.offFailed), app.has(text.turnOff)]).toEqual([true, true]);

  cloud.mode = 'ok';
  await app.tap(text.turnOff);
  await app.last(text.offConfirm);
  await app.wait(100);
  expect([app.sees(text.introTitle), app.sees(text.offFailed)]).toEqual([true, false]);
  expect([cloud.files(cloud.only).size, runIds(phone)]).toEqual([0, ['run-1', 'run-2']]);
});

it('says that the backup was turned off on another phone, and uploads nothing more', async () => {
  const app = await start(phoneWith(1));
  await app.setUp();
  const backup = cloud.backups.get(cloud.only)!;
  backup.closed = true;
  backup.files.clear();
  jest.setSystemTime(Date.now() + 2 * DAY);
  await app.reopen();
  expect([app.sees(text.closed), app.has(text.setUp), app.has(text.restore)]).toEqual([true, true, true]);
  for (const open of [text.setUp, text.restore]) {
    await app.tap(open);
    expect(app.screen.queryByRole('checkbox', { name: text.accept })).not.toBeNull();
    await app.pressBack();
  }
  await app.pressBack();
  expect([app.row(text.closedRow), backup.files.size]).toEqual([true, 0]);
});

it('does not turn the backup on again without the risks, when another phone turned it off during a new password', async () => {
  const phone = phoneWith(1);
  const app = await start(phone);
  await app.setUp();
  await app.tap(text.renew);
  const backup = cloud.backups.get(cloud.only)!;
  backup.closed = true;
  backup.files.clear();
  jest.setSystemTime(Date.now() + 2 * DAY);
  await app.reopen();
  phone.autofill = [];
  await app.confirm();
  expect(phone.autofill.map(({ action }) => action)).toEqual(['cancel']);
  expect([cloud.backups.size, app.sees(text.closed)]).toEqual([1, true]);
  await app.tap(text.setUp);
  await app.accept();
  await app.confirm();
  expect([cloud.backups.size, app.sees(text.complete)]).toEqual([2, true]);
});

it('does not restore without the risks, when another phone turned the backup off while the password was asked again', async () => {
  const phone = phoneWith(1);
  let app = await start(phone);
  await app.setUp();
  const [backup] = cloud.backups.values();
  phone.secrets.clear();
  app = await start(phone);
  await app.reopen();
  await app.tap(en.settings.title);
  await app.tap(new RegExp(`^${text.title}, `));
  await app.tap(text.enter);
  const { cloud: ofPhone } = require('../../src/platform/cloud');
  jest.spyOn(ofPhone, 'status').mockReturnValue({ ...ofPhone.status(), state: 'closed' });
  const before = cloud.requests.length;
  await app.restore('ABCDE-FGHJK-LMNPQ-RSTUV-WXYZ2');
  expect([cloud.requests.length, app.screen.queryByLabelText(text.restoreLabel), backup!.closed]).toEqual([before, null, false]);
  expect(phone.autofill.at(-1)!.action).toBe('cancel');
});

it('asks for the password again when the phone cannot read it any more', async () => {
  const phone = phoneWith(1);
  let app = await start(phone);
  const password = await app.setUp();
  phone.secrets.clear();
  app = await start(phone);
  await app.reopen();
  await app.go();
  await app.run(2);
  await app.tap('Pause');
  await app.finish();
  await app.wait(100);
  await app.tap(en.settings.title);
  expect(app.row(text.lockedRow)).toBe(true);
  await app.tap(new RegExp(`^${text.title}, `));
  expect(app.sees(text.locked)).toBe(true);
  await app.tap(text.enter);
  await app.restore(password);
  await app.wait(100);
  expect(cloud.files(cloud.only).size).toBe(2);
});

it('does not turn on when the password cannot be kept', async () => {
  const phone = phoneWith(1);
  const app = await start(phone);
  phone.secretsBroken = true;
  await app.setUp();
  expect(phone.autofill).toEqual([]);
  expect([app.sees(en.password.saveFailed), cloud.backups.size === 0 || cloud.files(cloud.only).size === 0]).toEqual([true, true]);
});

describe('the start screen', () => {
  const STUCK = `${text.stuckOne} ${text.stuckHint}`;

  it('warns after a week of waiting, until it is dismissed or Draf is opened again', async () => {
    const app = await start(phoneWith(1));
    cloud.before = (method) => { if (method === 'add') cloud.mode = 'offline'; };
    await app.setUp();
    await app.pressBack();
    await app.pressBack();
    expect(app.sees(STUCK)).toBe(false);
    jest.setSystemTime(Date.now() + 6 * DAY);
    await app.reopen();
    expect(app.sees(STUCK)).toBe(false);
    jest.setSystemTime(Date.now() + 2 * DAY);
    await app.reopen();
    expect(app.sees(STUCK)).toBe(true);
    await app.tap(en.backup.dismiss);
    expect(app.sees(STUCK)).toBe(false);
    await app.reopen();
    await app.tap(text.view);
    expect(app.sees(text.againOne)).toBe(true);
    await app.pressBack();
    expect(app.mode()).toBe('idle');
    cloud.before = null;
    cloud.mode = 'ok';
    await app.reopen();
    expect(app.sees(STUCK)).toBe(false);
  });

  it('does not ask for an export while the cloud backup works', async () => {
    const app = await start(phoneWith(6));
    const reminder = '6 activities are not in an export yet.';
    expect(app.sees(reminder)).toBe(true);
    await app.setUp();
    await app.pressBack();
    await app.pressBack();
    expect(app.sees(reminder)).toBe(false);
  });
});

it('deletes an activity from the backup too, and later when there is no connection', async () => {
  const app = await start(phoneWith(2));
  await app.setUp();
  await app.pressBack();
  await app.pressBack();
  cloud.mode = 'offline';
  await app.openActivity();
  await app.fromMenu(en.deleteActivity.open);
  expect(app.sees(`${en.deleteActivity.cloud} ${en.deleteActivity.cloudGone}`)).toBe(true);
  await app.tap(en.deleteActivity.confirm);
  await app.wait(100);
  expect(cloud.files(cloud.only).size).toBe(2);
  cloud.mode = 'ok';
  await app.reopen();
  expect(cloud.files(cloud.only).size).toBe(1);
});

it('does not say on the export page that runs are only on this phone', async () => {
  const app = await start(phoneWith(2));
  await app.openExport();
  expect(app.sees(en.backup.why)).toBe(true);
  await app.pressBack();
  await app.pressBack();
  await app.setUp();
  await app.pressBack();
  await app.tap(/^Export, /);
  expect([app.sees(en.backup.whyCloud), app.sees(en.backup.why), app.sees(en.backup.onlyHere.replace('{{count}}', '2'))]).toEqual([true, false, false]);
});
