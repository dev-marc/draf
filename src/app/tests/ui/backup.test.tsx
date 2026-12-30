import type * as ReactNative from 'react-native';
import { createSqlRunStore } from '../../src/data/sqlRunStore';
import en from '../../src/locales/en.json';
import nl from '../../src/locales/nl.json';
import { fixAt, newRun } from '../support/fixtures';
import { ACTIVITY, closeApp, launch, T0 } from '../support/launch';
import type { Phone } from '../support/native';

const autofillFields = (): string[] => (require('../support/native') as typeof import('../support/native')).autofillFields();

jest.mock('expo-location/next', () => require('../support/native').expoLocationNext);
jest.mock('expo-battery', () => require('../support/native').expoBattery);
jest.mock('expo-sqlite', () => require('../support/native').expoSqlite);
jest.mock('expo-file-system', () => require('../support/native').expoFileSystem);
jest.mock('expo-sharing', () => require('../support/native').expoSharing);
jest.mock('react-native-zip-archive', () => require('../support/native').zipArchive);
jest.mock('expo-secure-store', () => require('../support/native').expoSecureStore);
jest.mock('expo-clipboard', () => require('../support/native').expoClipboard);
jest.mock('../../src/platform/autofill', () => require('../support/native').drafAutofill);
jest.mock('@maplibre/maplibre-react-native', () => require('../support/native').mapLibre());
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

const NAME = 'draf-export-2026-12-23.zip';
const PICKED = `content://documents/document/${NAME}`;
const SHOWN = /^[A-Z2-9]{5}-[A-Z2-9]{5}-\s/;
const LABEL = en.password.section;

beforeEach(() => {
  jest.useFakeTimers({ now: T0 });
});
afterEach(async () => {
  await closeApp();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

/** A phone with finished runs, one per hour. */
function phoneWith(runs: number): Phone {
  const phone: Phone = jest.requireActual('../support/native').newPhone();
  addRuns(phone, 1, runs);
  return phone;
}
function addRuns(phone: Phone, from: number, to: number) {
  const store = createSqlRunStore(phone.db);
  for (let n = from; n <= to; n++) {
    const at = T0 - n * 3_600_000;
    store.createRun(newRun({ id: `run-${n}`, startedAt: at }));
    [0, 1, 2].forEach((i) => store.appendFix(`run-${n}`, 0, { ...fixAt(0, i * 5), t: at + 1000 + i * 1000 }));
    store.finish(`run-${n}`, at + 60_000, { elapsedMs: 60_000, distanceM: 10, pointCount: 3 });
  }
}
const stored = (phone: Phone) => ['runs', 'segments', 'fixes'].map((table) =>
  phone.db.getAllSync<Record<string, unknown>>(`SELECT * FROM ${table} ORDER BY 1, 2, 3`, [])
    .map(({ backed_up: _, analyzed: _a, distance_m: _d, moving_s: _m, ...row }) => row));

type App = Awaited<ReturnType<typeof launch>>;
const sees = (app: App, text: string | RegExp) => app.screen.queryByText(text) !== null;
const has = (app: App, name: string) => app.screen.queryByRole('button', { name }) !== null;
const isDisabled = (app: App, name: string) => app.button(name).props.accessibilityState.disabled as boolean;
const type = async (app: App, label: string, text: string) => {
  await app.fireEvent.changeText(app.screen.getByLabelText(label), text);
};
const pressBack = async (app: App) => {
  const { DeviceEventEmitter }: typeof ReactNative = require('react-native');
  DeviceEventEmitter.emit('hardwareBackPress');
  await app.wait(0);
};

/** From the start screen to "Your export is ready". Returns the password that was shown. */
async function makeFirst(app: App): Promise<string> {
  await app.openExport();
  await app.tap('Export activities');
  return confirmPassword(app);
}
async function confirmPassword(app: App): Promise<string> {
  const password = (app.screen.getByText(SHOWN).props.children as string).replaceAll('\n', '');
  await app.tap('I have saved it');
  await type(app, LABEL, password);
  await app.tap('Continue');
  return password;
}
const protect = (app: App) => app.fireEvent.press(app.screen.getByRole('switch', { name: en.backup.protect }));
const isProtected = (app: App) =>
  app.screen.getByRole('switch', { name: en.backup.protect }).props.accessibilityState.checked as boolean;
/** The files that were given to other apps, oldest first. */
const sharedUris = (app: App) => app.native.expoSharing.shareAsync.mock.calls.map(([uri]) => uri);
async function shareAndSave(app: App) {
  await app.tap('Share');
  await app.tap('Yes, saved');
  app.screen.getByText('Export made');
}
const unpack = (file: { content: string }) => JSON.parse(file.content.slice(2)) as
  { password: string | null; method: string | null; entries: Record<string, string> };
const newest = (app: App, phone: Phone) => phone.files.get(sharedUris(app).at(-1)!)!;
/** Exports `runs` runs, shares the file and returns it with its password. */
async function backupOf(runs: number, { open = false } = {}) {
  const phone = phoneWith(runs);
  const app = await launch(phone);
  let password: string | null = null;
  if (open) {
    await app.openExport();
    await protect(app);
    await app.tap('Export activities');
  } else password = await makeFirst(app);
  await shareAndSave(app);
  return { phone, app, password: password!, zip: newest(app, phone) };
}
/** A phone on which the user is about to choose the given file. */
function phoneWithFile(runs: number, file: { content: string; lastModified: number }): Phone {
  const phone = phoneWith(runs);
  phone.pickedFile = PICKED;
  phone.files.set(phone.pickedFile, file);
  return phone;
}
const edit = (zip: { content: string }, change: (entries: Record<string, string>) => void) => {
  const data = JSON.parse(zip.content.slice(2));
  change(data.entries);
  return { content: `PK${JSON.stringify(data)}`, lastModified: 0 };
};

describe('making an export', () => {
  const missing = (phone: Phone) => createSqlRunStore(phone.db).backupState().missing;

  it('goes from the first password to a shared file', async () => {
    const phone = phoneWith(2);
    const app = await launch(phone);
    await app.openExport();
    app.screen.getByText('None yet');
    app.screen.getByText('2 activities are only on this phone.');
    app.screen.getByText(en.backup.why);
    app.screen.getByText(en.backup.protected);
    expect([isProtected(app), has(app, 'Make new password')]).toEqual([true, false]);

    await app.tap('Export activities');
    app.screen.getByText(en.password.once);
    const shown = (app.screen.getByText(SHOWN).props.children as string).replaceAll('\n', '');
    await app.tap('Copy');
    expect(phone.clipboard).toEqual({ text: shown, isSensitive: true });
    expect(has(app, 'Copied')).toBe(true);
    const password = await confirmPassword(app);
    expect(password).toBe(shown);

    app.screen.getByText('Your export is ready');
    app.screen.getByText(/^2 activities in one file\. Keep it outside this phone/);
    expect([has(app, 'Close'), sees(app, /folder…|Choose folder/)]).toEqual([true, false]);
    await app.tap('Share');
    const [uri, options] = app.native.expoSharing.shareAsync.mock.calls.at(-1)!;
    expect(uri.split('/').at(-1)).toBe(NAME);
    expect(options).toMatchObject({ mimeType: 'application/zip' });
    app.screen.getByText('Export saved?');
    await app.tap('Yes, saved');
    app.screen.getByText('Export made');
    app.screen.getByText(NAME);
    app.screen.getByText(en.save.advice);

    const zip = unpack(phone.files.get(uri)!);
    expect([zip.password, zip.method]).toEqual([password, 'AES-256']);
    expect(Object.keys(zip.entries)).toEqual(['draf-back-up.json', 'run-001.json', 'run-001.gpx', 'run-002.json', 'run-002.gpx']);
    // Nothing else is left on the phone, and never more than one run was readable.
    expect([...phone.files.keys()]).toEqual([uri]);
    expect(Math.max(...phone.readable.map((files) => files.length))).toBe(2);

    await app.tap('Done');
    app.screen.getByText('23 December 2026');
    app.screen.getByText('All activities are in an export.');
    await app.back();
    app.screen.getByText('Last export: 23 December 2026');
  });

  it('makes a file without a password after a warning, and remembers that choice', async () => {
    const { phone, app, zip } = await backupOf(2, { open: true });
    expect([unpack(zip).password, phone.secrets.size]).toEqual([null, 0]);
    expect(Object.keys(unpack(zip).entries)).toHaveLength(5);
    const again = await launch(phone);
    await again.openExport();
    expect(isProtected(again)).toBe(false);
    expect([sees(again, en.backup.unprotected), sees(again, en.backup.protected)]).toEqual([true, false]);
    await protect(again);
    expect([sees(again, en.backup.unprotected), sees(again, en.backup.protected)]).toEqual([false, true]);
    await again.tap('Export activities');
    again.screen.getByText(SHOWN);
    expect(app).toBeDefined();
  });

  it('still exports without a password when that choice cannot be stored', async () => {
    const phone = phoneWith(1);
    const app = await launch(phone);
    await app.openExport();
    phone.db.execSync("CREATE TRIGGER full BEFORE INSERT ON settings BEGIN SELECT RAISE(ABORT, 'disk full'); END");
    await protect(app);
    app.screen.getByText(en.backup.unprotected);
    await app.tap('Export activities');
    await app.tap('Share');
    expect(unpack(newest(app, phone)).password).toBeNull();
  });

  it('puts the same GPX file in the zip as the GPX button', async () => {
    const { phone, app, zip } = await backupOf(1);
    await app.tap('Done');
    await app.back();
    await app.back();
    await app.tap(ACTIVITY);
    await app.fromMenu('Download GPX');
    expect(unpack(zip).entries['run-001.gpx']).toBe(newest(app, phone).content);
  });

  it('has the labels in both GPX files, in the language of the app', async () => {
    const phone = { ...phoneWith(1), language: 'nl_NL' };
    const labels = ['draf:race', 'Rock & roll'];
    const store = createSqlRunStore(phone.db);
    store.editRun('run-1', { type: 'road', name: null, description: null, labels, gear: null }, null, T0, labels);
    store.setProtectsExport(false);
    const app = await launch(phone);
    const words = '<keywords>Wedstrijd, Rock &amp; roll</keywords>';
    await app.tap(/december 2026/i);
    await app.fromMenu(nl.activity.download);
    expect(newest(app, phone).content).toContain(words);
    await app.back();
    await app.tap(nl.settings.title);
    await app.tap(new RegExp(`^${nl.backup.title}`));
    await app.tap(nl.backup.make);
    await app.tap('Delen');
    expect(unpack(newest(app, phone)).entries['run-001.gpx']).toContain(words);
  });

  it('does not continue without the whole password, and can show the password again until then', async () => {
    const phone = phoneWith(1);
    const app = await launch(phone);
    await app.openExport();
    await app.tap('Export activities');
    const shown = app.screen.getByText(SHOWN).props.children as string;
    await app.tap('I have saved it');
    expect(isDisabled(app, 'Continue')).toBe(true);
    await app.fireEvent(app.screen.getByLabelText(LABEL), 'submitEditing');
    expect(sees(app, en.restore.wrong)).toBe(false);
    await type(app, LABEL, shown.slice(-5));
    await app.tap('Continue');
    app.screen.getByText(en.restore.wrong);
    await app.fireEvent(app.screen.getByLabelText(LABEL), 'submitEditing');
    await app.wait(0);
    app.screen.getByText('Check');
    expect([phone.secrets.size, phone.files.size, phone.autofill]).toEqual([0, 0, []]);
    await app.back();
    expect(phone.autofill.map(({ action }) => action)).toEqual(['cancel']);
    expect(app.screen.getByText(SHOWN).props.children).toBe(shown);

    await app.back();
    expect(phone.secrets.size).toBe(0);
    await app.tap('Export activities');
    expect(app.screen.getByText(SHOWN).props.children).not.toBe(shown);
  });

  it('lets a password manager save the whole password, under a name with the time at which it was made', async () => {
    const phone = phoneWith(1);
    const app = await launch(phone);
    await app.openExport();
    await app.tap('Export activities');
    app.screen.getByText(en.password.offer);
    expect(autofillFields()).toEqual([]);
    const password = (app.screen.getByText(SHOWN).props.children as string).replaceAll('\n', '');
    await app.wait(120_000);
    await app.tap('Copy');
    await app.tap('I have saved it');
    // Android skips fields that are not editable, so the name only undoes every change.
    const name = () => app.screen.getByLabelText(en.password.name);
    expect(name().props.editable).not.toBe(false);
    await app.fireEvent.changeText(name(), 'Something else');
    expect(name().props.value).toBe('Draf export 2026-12-23 18:35');
    expect(phone.autofill).toEqual([]);
    const typed = password.toLowerCase();
    await type(app, LABEL, typed);
    await app.tap('Continue');
    app.screen.getByText('Your export is ready');
    expect(phone.autofill).toEqual([{ action: 'commit', fields: ['username: Draf export 2026-12-23 18:35', `password: ${typed}`] }]);
  });

  it('uses the stored password for the next export, without showing it', async () => {
    const { phone, app, password } = await backupOf(1);
    await app.tap('Done');
    await app.tap('Export activities');
    expect(sees(app, SHOWN)).toBe(false);
    await shareAndSave(app);
    expect(unpack(newest(app, phone)).password).toBe(password);
  });

  it('makes a new password when the protected storage lost the old one', async () => {
    const { phone, app } = await backupOf(1);
    phone.secrets.clear();
    await app.tap('Done');
    await app.tap('Export activities');
    app.screen.getByText(SHOWN);
  });

  it('makes no export when the password cannot be stored', async () => {
    const phone = phoneWith(1);
    phone.secretsBroken = true;
    const app = await launch(phone);
    await makeFirst(app);
    app.screen.getByText(en.password.saveFailed);
    expect([phone.files.size, phone.autofill]).toEqual([0, []]);
    const right = app.screen.getByLabelText(LABEL).props.value as string;
    await type(app, LABEL, 'WRONG');
    await app.tap('Continue');
    expect([sees(app, en.restore.wrong), sees(app, en.password.saveFailed)]).toEqual([true, false]);
    await type(app, LABEL, right);
    await app.tap('Continue');
    expect([sees(app, en.restore.wrong), sees(app, en.password.saveFailed)]).toEqual([false, true]);
  });

  it('warns before a new password, and then goes straight on to a new export that uses it', async () => {
    const { phone, app, password } = await backupOf(1);
    await app.tap('Done');
    await protect(app);
    await app.tap('Make new password');
    app.screen.getByText(en.password.renewText);
    await app.tap('Cancel');
    expect(sees(app, en.password.renewText)).toBe(false);
    await app.tap('Make new password');
    await app.fireEvent.press(app.screen.getAllByRole('button', { name: 'Make new password' }).at(-1)!);
    await app.wait(0);
    expect([...phone.secrets.values()]).toEqual([password]); // until the new one is confirmed
    const renewed = await confirmPassword(app);
    expect(renewed).not.toBe(password);
    expect([...phone.secrets.values()]).toEqual([renewed]);
    app.screen.getByText(/^1 activity in one file\./);
    await app.tap('Share');
    expect(unpack(newest(app, phone)).password).toBe(renewed);
  });

  it.each(['Close', 'the back button'])('removes the file and does not count with %s without sharing', async (way) => {
    const phone = phoneWith(1);
    const app = await launch(phone);
    await makeFirst(app);
    expect(phone.files.size).toBe(1);
    if (way === 'Close') await app.tap('Close');
    else {
      await app.fireEvent(app.screen.getByText('Your export is ready'), 'requestClose');
      await app.wait(0);
    }
    expect([sees(app, 'Your export is ready'), phone.files.size, missing(phone)]).toEqual([false, 0, 1]);
    app.screen.getByText('1 activity is only on this phone.');
  });

  it('does not count when making or sharing fails, and leaves nothing behind', async () => {
    const phone = phoneWith(1);
    phone.zipFails = true;
    const app = await launch(phone);
    await makeFirst(app);
    app.screen.getByText(en.backup.makeFailed);
    expect([missing(phone), phone.files.size]).toEqual([1, 0]);
    phone.zipFails = false;

    await app.tap('Export activities');
    phone.moveFails = true;
    await app.tap('Share');
    app.screen.getByText(en.save.failed);
    expect(sees(app, 'Export saved?')).toBe(false);
    phone.moveFails = false;
    app.native.expoSharing.shareAsync.mockRejectedValueOnce(new Error('no menu'));
    await app.tap('Share');
    app.screen.getByText(en.save.failed);
    await app.tap('Share');
    app.screen.getByText('Export saved?');
    // The name does not change by trying again.
    expect(sharedUris(app).map((uri) => uri.split('/').at(-1))).toEqual([NAME, NAME]);
    await app.tap('No');
    expect(missing(phone)).toBe(1);

    await app.tap('Close');
    await app.tap('Export activities');
    app.native.expoSharing.shareAsync.mockRejectedValueOnce(new Error('no menu'));
    await app.tap('Share');
    await app.tap('Close');
    // Only the file that another app got is still there.
    expect([...phone.files.keys()]).toEqual([sharedUris(app)[1]]);
  });

  it.each(['the screen is made again', 'Draf is closed'])('leaves no readable file when sharing failed and %s', async (what) => {
    const phone = phoneWith(1);
    const app = await launch(phone);
    await app.openExport();
    await protect(app);
    await app.tap('Export activities');
    app.native.expoSharing.shareAsync.mockRejectedValueOnce(new Error('no menu'));
    await app.tap('Share');
    app.screen.getByText(en.save.failed);
    expect(phone.files.size).toBe(1);
    if (what === 'Draf is closed') await launch(phone);
    else await app.recreate();
    await app.wait(0);
    expect(phone.files.size).toBe(0);
  });

  it('leaves no readable file when making it fails halfway', async () => {
    const phone = phoneWith(2);
    const app = await launch(phone);
    await app.openExport();
    await protect(app);
    const zip = app.native.zipArchive.zip;
    let calls = 0;
    let before = 0;
    jest.spyOn(app.native.zipArchive, 'zip').mockImplementation(async (...args) => {
      if (++calls < 3) return zip(...args);
      before = [...phone.files.keys()].filter((uri) => uri.endsWith('.zip')).length;
      throw new Error('full');
    });
    await app.tap('Export activities');
    app.screen.getByText(en.backup.makeFailed);
    expect([before, phone.files.size]).toEqual([1, 0]);
  });

  it('counts only after a yes, and keeps a shared file for the other app', async () => {
    const phone = phoneWith(1);
    const app = await launch(phone);
    await makeFirst(app);
    await app.tap('Share');
    await app.tap('No');
    expect(missing(phone)).toBe(1);
    app.screen.getByText('Your export is ready');
    await app.tap('Close');
    await app.tap('Export activities');
    await shareAndSave(app);
    expect(missing(phone)).toBe(0);
    const uris = sharedUris(app);
    expect(new Set(uris).size).toBe(2);
    expect(uris.map((uri) => phone.files.has(uri))).toEqual([true, true]);
  });

  it('ignores other taps while the share menu is open', async () => {
    const phone = phoneWith(1);
    const app = await launch(phone);
    await makeFirst(app);
    let choose = () => {};
    app.native.expoSharing.shareAsync.mockImplementationOnce(() => new Promise<void>((resolve) => { choose = resolve; }));
    const button = app.button('Share');
    await app.fireEvent.press(button);
    await app.fireEvent.press(button);
    await app.fireEvent(app.screen.getByText('Your export is ready'), 'requestClose');
    await app.wait(0);
    app.screen.getByText('Your export is ready');
    expect(sharedUris(app)).toHaveLength(1);
    choose();
    await app.wait(0);
    app.screen.getByText('Export saved?');
  });

  it('is not possible without activities', async () => {
    const app = await launch(phoneWith(0));
    await app.openExport();
    app.screen.getByText('There are no activities yet.');
    expect(isDisabled(app, 'Export activities')).toBe(true);
  });
});

describe('restoring', () => {
  it('lets a password manager fill in the name and password, and waits for the button', async () => {
    const { zip, password } = await backupOf(1);
    const phone = phoneWithFile(0, zip);
    const app = await launch(phone);
    await app.openExport();
    await app.tap('Restore export');
    expect(autofillFields()).toEqual(['username: ', 'password: ']);
    // The keyboard must not learn, correct or suggest a password.
    expect(app.screen.getByLabelText(LABEL).props).toMatchObject({ autoCorrect: false, keyboardType: 'visible-password', multiline: true, submitBehavior: 'submit' });
    expect(app.screen.getByLabelText(en.password.nameOptional).props).toMatchObject({ autoCorrect: false });
    await type(app, LABEL, 'WRONG');
    await app.tap('Restore');
    app.screen.getByText(en.restore.wrong);
    expect(phone.autofill).toEqual([]);
    await type(app, en.password.nameOptional, 'Draf export 2026-12-23 18:35');
    await type(app, LABEL, password);
    await app.wait(1000);
    expect([sees(app, 'Restored'), phone.autofill]).toEqual([false, []]);
    await app.tap('Restore');
    app.screen.getByLabelText('Added 1');
    expect(phone.autofill).toEqual([{ action: 'commit', fields: ['username: Draf export 2026-12-23 18:35', `password: ${password}`] }]);
  });

  it('keeps the fields as they are while the password is checked, also when Android then hears that it is right', async () => {
    const { zip, password } = await backupOf(1);
    const phone = phoneWithFile(0, zip);
    const app = await launch(phone);
    await app.openExport();
    await app.tap('Restore export');
    for (const typed of ['WRONG', password]) {
      let unpacked = () => {};
      phone.unpackBusy = new Promise((done) => { unpacked = done; });
      await type(app, LABEL, typed);
      await app.tap('Restore');
      await type(app, LABEL, 'CHANGED');
      await type(app, en.password.nameOptional, 'Changed');
      expect([autofillFields(), phone.autofill]).toEqual([['username: ', `password: ${typed}`], []]);
      unpacked();
      await app.wait(0);
    }
    app.screen.getByLabelText('Added 1');
    expect(phone.autofill).toEqual([{ action: 'commit', fields: ['username: ', `password: ${password}`] }]);
  });

  it.each([['cannot be opened', 'cancel'], ['no longer fits after it was opened', 'commit']] as const)(
    'tells Android once what happened when a file %s', async (_, action) => {
      const { zip, password } = await backupOf(1);
      const phone = phoneWithFile(0, zip);
      const app = await launch(phone);
      await app.openExport();
      await app.tap('Restore export');
      await type(app, LABEL, password);
      if (action === 'cancel') phone.unpackFails = true;
      else jest.spyOn(require('../../src/platform/recorder').store, 'addRestored').mockImplementation(() => { throw new Error('full'); });
      await app.tap('Restore');
      app.screen.getByRole('button', { name: en.restore.other });
      expect(phone.autofill).toEqual([{ action, fields: ['username: ', `password: ${password}`] }]);
    });

  it('lets nothing be saved when the runner leaves', async () => {
    const { zip } = await backupOf(1);
    const phone = phoneWithFile(0, zip);
    const app = await launch(phone);
    await app.openExport();
    await app.tap('Restore export');
    await type(app, LABEL, 'WRONG');
    await app.back();
    expect(phone.autofill).toEqual([{ action: 'cancel', fields: ['username: ', 'password: WRONG'] }]);
  });

  it('asks for the password on a new phone, keeps it, and gives everything back', async () => {
    const { phone: old, zip, password } = await backupOf(3);
    const phone = phoneWithFile(0, zip);
    const app = await launch(phone);
    await app.openExport();
    await app.tap('Restore export');
    app.screen.getByText(NAME);
    expect(sees(app, en.restore.wrong)).toBe(false);

    await type(app, LABEL, 'FOUT2');
    await app.tap('Restore');
    app.screen.getByText(en.restore.wrong);
    expect(phone.secrets.size).toBe(0);

    await type(app, LABEL, ` ${password.toLowerCase()} `);
    await app.tap('Restore');
    app.screen.getByLabelText('Added 3');
    app.screen.getByLabelText('Failed 0');
    expect(stored(phone)).toEqual(stored(old));
    expect([...phone.secrets.values()]).toEqual([password]);
    expect([...phone.files.keys()]).toEqual([phone.pickedFile]);
    expect(phone.readable.every((files) => files.length <= 1)).toBe(true);

    await app.tap('To activities');
    expect(app.screen.getAllByRole('button', { name: ACTIVITY })).toHaveLength(3);

    // Again: no password needed, and nothing changes.
    await app.openExport();
    await app.tap('Restore export');
    app.screen.getByLabelText('Added 0');
    app.screen.getByLabelText('Already there 3');
    expect(stored(phone)).toEqual(stored(old));
  });

  it.each(['never had one', 'has one'])('needs no password for a file without one, on a phone that %s', async (kind) => {
    const { phone: old, zip } = await backupOf(3, { open: true });
    const phone = phoneWithFile(0, zip);
    if (kind === 'has one') phone.secrets.set('back-up-password', 'EIGEN');
    const secrets = [...phone.secrets.values()];
    const app = await launch(phone);
    await app.openExport();
    await app.tap('Restore export');
    app.screen.getByLabelText('Added 3');
    expect(stored(phone)).toEqual(stored(old));
    expect([...phone.secrets.values()]).toEqual(secrets);
    expect([...phone.files.keys()]).toEqual([phone.pickedFile]);
  });

  it.each([true, false])('explains what is wrong with a file without a password: damaged %s', async (damaged) => {
    const { zip } = await backupOf(1, { open: true });
    const phone = phoneWithFile(0, edit(zip, (entries) => {
      if (damaged) Object.keys(entries).forEach((name) => { entries[name] = 'DAMAGED'; });
      else delete entries['draf-back-up.json'];
    }));
    const app = await launch(phone);
    await app.openExport();
    await app.tap('Restore export');
    app.screen.getByText(damaged ? en.restore.unreadable : en.restore.notBackup);
    expect(stored(phone)).toEqual([[], [], []]);
  });

  it.each(['before the start', 'an activity'])('goes to the activities afterwards, also with the settings opened from %s', async (from) => {
    const { zip, password } = await backupOf(3);
    const app = await launch(phoneWithFile(1, zip));
    if (from === 'an activity') await app.openActivity();
    else await app.tap('Go');
    await app.fireEvent.press(app.screen.getByRole('link', { name: en.route.settings }));
    await app.wait(0);
    await app.tap(/^Export, /);
    await app.tap('Restore export');
    await type(app, LABEL, password);
    await app.tap('Restore');
    await app.tap('To activities');
    expect([app.mode(), app.screen.queryByRole('button', { name: en.edit.title })]).toEqual(['idle', null]);
    // The settings then belong to the list again.
    await app.tap('Settings');
    await app.back();
    expect(app.mode()).toBe('idle');
  });

  it('keeps the own password of a phone that already has one', async () => {
    const { zip, password } = await backupOf(1);
    const phone = phoneWithFile(0, zip);
    phone.secrets.set('back-up-password', 'EIGEN');
    const app = await launch(phone);
    await app.openExport();
    await app.tap('Restore export');
    await type(app, LABEL, password);
    await app.tap('Restore');
    app.screen.getByLabelText('Added 1');
    expect([...phone.secrets.values()]).toEqual(['EIGEN']);
  });

  it('restores the rest when one run is damaged, and says so', async () => {
    const { zip } = await backupOf(3);
    const phone = phoneWithFile(0, edit(zip, (entries) => { entries['run-002.json'] = 'DAMAGED'; }));
    phone.secrets.set('back-up-password', JSON.parse(zip.content.slice(2)).password);
    const app = await launch(phone);
    await app.openExport();
    await app.tap('Restore export');
    app.screen.getByLabelText('Added 2');
    app.screen.getByLabelText('Failed 1');
    app.screen.getByText(en.restore.damagedOne);
  });

  it.each<[keyof typeof en.restore, (zip: { content: string; lastModified: number }) => { content: string; lastModified: number }, Partial<Phone>]>([
    ['notBackup', () => ({ content: 'just some text', lastModified: 0 }), {}],
    ['notBackup', (zip) => edit(zip, (entries) => { delete entries['draf-back-up.json']; }), {}],
    ['unreadable', () => ({ content: 'PK but cut off', lastModified: 0 }), {}],
    ['tooNew', (zip) => edit(zip, (entries) => { entries['draf-back-up.json'] = '{"format":2}'; }), {}],
    ['noSpace', (zip) => zip, { freeSpace: 100 }],
    ['noSpace', (zip) => zip, { freeSpace: 1e6, copyFails: true }],
    ['noSpace', (zip) => zip, { freeSpace: 1e6, unpackFails: true }],
    ['unreadable', (zip) => zip, { copyFails: true }],
  ])('explains why nothing changed: %s', async (key, change, over) => {
    const { zip } = await backupOf(1);
    const phone = Object.assign(phoneWithFile(0, change(zip)), over);
    phone.secrets.set('back-up-password', JSON.parse(zip.content.slice(2)).password);
    const before = stored(phone);
    const app = await launch(phone);
    await app.openExport();
    await app.tap('Restore export');
    app.screen.getByText(en.restore[key]);
    expect(stored(phone)).toEqual(before);
    expect([...phone.files.keys()]).toEqual([phone.pickedFile]);
    expect(has(app, 'Choose another file')).toBe(true);
  });

  it('stays on the same screen when the user chooses no file', async () => {
    const app = await launch(phoneWith(1));
    await app.openExport();
    await app.tap('Restore export');
    app.screen.getByText('Last export');
  });
});

describe('when Android makes the screen again', () => {
  it.each(['Share', 'Restore export'])('still makes and restores exports when Android never answers: %s', async (action) => {
    const { phone, app, zip } = await backupOf(1);
    await app.tap('Done');
    if (action === 'Share') {
      await app.tap('Export activities');
      app.native.expoSharing.shareAsync.mockImplementationOnce(() => new Promise(() => {}));
    }
    phone.pickerOpen = new Promise(() => {});
    await app.tap(action);
    await app.recreate();
    phone.pickerOpen = null;
    phone.pickedFile = 'content://documents/document/export.zip';
    phone.files.set(phone.pickedFile, zip);
    await app.openExport();
    await app.tap('Restore export');
    app.screen.getByLabelText('Already there 1');
    await app.back();
    await app.tap('Export activities');
    await shareAndSave(app);
  });

  it('removes a readable file that was not shared', async () => {
    const phone = phoneWith(1);
    const app = await launch(phone);
    await app.openExport();
    await protect(app);
    await app.tap('Export activities');
    expect(phone.files.size).toBe(1);
    await app.recreate();
    await app.wait(0);
    expect(phone.files.size).toBe(0);
  });

  it('lets a new export wait for one that is still being made', async () => {
    const { phone, app } = await backupOf(2);
    await app.tap('Done');
    let finish = () => {};
    phone.zipBusy = new Promise((resolve) => { finish = resolve; });
    phone.readable = [];
    await app.tap('Export activities');
    await app.recreate();
    await app.openExport();
    await app.tap('Export activities');
    app.screen.getByText('Making export…');
    await app.back();
    app.screen.getByText('Making export…'); // it cannot be left now
    phone.zipBusy = null;
    finish();
    await app.wait(0);
    await shareAndSave(app);
    expect(Object.keys(unpack(newest(app, phone)).entries)).toHaveLength(5);
    // One zip after the other: the manifest and two runs, twice, with the files of one run at a time.
    expect(phone.readable.map((files) => files.length)).toEqual([1, 2, 2, 1, 2, 2]);
  });
});

describe('when a restore is still running and Android makes the screen again', () => {
  it.each(['stored', 'typed'])('a new export waits, so that every run is restored: %s password', async (kind) => {
    const { zip, password } = await backupOf(3);
    const phone = phoneWithFile(1, zip);
    phone.secrets.set('back-up-password', kind === 'stored' ? password : 'EIGEN');
    const app = await launch(phone);
    let finish = () => {};
    const halfway = new Promise<void>((resolve) => { finish = resolve; });
    const unzip = app.native.zipArchive.unzipWithPassword;
    jest.spyOn(app.native.zipArchive, 'unzipWithPassword').mockImplementation(async (...args) => {
      if (args[2] === password && args[3][0] === 'run-002.json') await halfway;
      return unzip(...args);
    });
    await app.openExport();
    await app.tap('Restore export');
    if (kind === 'typed') {
      await type(app, LABEL, password);
      await app.tap('Restore');
    }
    app.screen.getByText('Restoring…');

    await app.recreate();
    await app.openExport();
    await app.tap('Export activities');
    finish();
    await app.wait(0);
    expect(stored(phone)[0]).toHaveLength(3);
    await shareAndSave(app);
    app.screen.getByText('3 activities');
  });
});

describe('the start screen', () => {
  const REMINDER = '5 activities are not in an export yet.';

  it('reminds from five runs, and "Dismiss" hides that until Draf is opened again', async () => {
    const phone = phoneWith(4);
    let app = await launch(phone);
    expect(has(app, 'Dismiss')).toBe(false);
    addRuns(phone, 5, 5);
    app = await launch(phone);
    app.screen.getByText(REMINDER);
    await app.tap('Dismiss');
    expect(sees(app, REMINDER)).toBe(false);
    await app.tap('Settings');
    await app.back();
    expect(sees(app, REMINDER)).toBe(false);
    await app.appState('background');
    await app.appState('active');
    app.screen.getByText(REMINDER);
    await app.tap('Dismiss');
    app = await launch(phone);
    app.screen.getByText(REMINDER);
  });

  it('opens the export page from the reminder, goes back to the start screen, and stops reminding after a confirmed export', async () => {
    const phone = phoneWith(5);
    const app = await launch(phone);
    await app.tap('Export activities'); // in the reminder
    app.screen.getByText('Last export');
    await app.back();
    expect(app.mode()).toBe('idle');
    await app.tap('Export activities');
    await app.tap('Export activities');
    await confirmPassword(app);
    await shareAndSave(app);
    await app.tap('Done');
    await pressBack(app);
    expect(app.mode()).toBe('idle');
    expect(sees(app, REMINDER)).toBe(false);
  });

  it('has no way to the settings or the export page during a run', async () => {
    const app = await launch(phoneWith(5));
    await app.go();
    expect([app.mode(), has(app, 'Settings'), sees(app, REMINDER)]).toEqual(['recording', false, false]);
    await app.run(3);
    await app.tap('Pause');
    expect([app.mode(), has(app, 'Settings'), sees(app, REMINDER)]).toEqual(['paused', false, false]);
  });

  it('removes readable files that were left when the app was closed halfway', async () => {
    const phone = phoneWith(0);
    phone.files.set('file:///data/user/0/run.draf.app/cache/backup/run-001.gpx', { content: 'x', lastModified: T0 });
    await launch(phone);
    expect(phone.files.size).toBe(0);
  });
});
