import type * as ReactNative from 'react-native';
import { createSqlRunStore } from '../../src/data/sqlRunStore';
import en from '../../src/locales/en.json';
import { fixAt, newRun } from '../support/fixtures';
import { ACTIVITY, closeApp, launch, T0 } from '../support/launch';
import type { Phone } from '../support/native';

jest.mock('expo-location/next', () => require('../support/native').expoLocationNext);
jest.mock('expo-battery', () => require('../support/native').expoBattery);
jest.mock('expo-sqlite', () => require('../support/native').expoSqlite);
jest.mock('expo-file-system', () => require('../support/native').expoFileSystem);
jest.mock('expo-sharing', () => require('../support/native').expoSharing);
jest.mock('react-native-zip-archive', () => require('../support/native').zipArchive);
jest.mock('expo-secure-store', () => require('../support/native').expoSecureStore);
jest.mock('expo-clipboard', () => require('../support/native').expoClipboard);
jest.mock('@maplibre/maplibre-react-native', () => require('../support/native').mapLibre());
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

const FOLDER = 'content://documents/tree/Back-ups';
const SAVED = `${FOLDER}/draf-back-up-2026-12-23.zip`;
const SHOWN = /^[A-Z2-9]{5}-[A-Z2-9]{5}-\s/;
const LABEL = en.password.check;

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
    .map(({ backed_up: _, analyzed: _a, distance_m: _d, ...row }) => row));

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

/** From the start screen to "Where do you want to save it?". Returns the password that was shown. */
async function makeFirst(app: App): Promise<string> {
  await app.tap('Backup');
  await app.tap('Make backup');
  return confirmPassword(app);
}
async function confirmPassword(app: App): Promise<string> {
  const password = (app.screen.getByText(SHOWN).props.children as string).replaceAll('\n', '');
  await app.tap('I have saved it');
  await type(app, LABEL, password.slice(-5));
  await app.tap('Continue');
  return password;
}
/** Makes a backup of `runs` runs in the folder and returns the file and its password. */
async function backupOf(runs: number) {
  const phone = phoneWith(runs);
  phone.pickedFolder = FOLDER;
  const app = await launch(phone);
  const password = await makeFirst(app);
  await app.tap('Choose folder');
  expect(sees(app, 'Backup made')).toBe(true);
  return { phone, app, password, zip: phone.files.get(SAVED)! };
}
/** A phone on which the user is about to choose the given file. */
function phoneWithFile(runs: number, file: { content: string; lastModified: number }): Phone {
  const phone = phoneWith(runs);
  phone.pickedFile = 'content://documents/document/draf-back-up-2026-12-23.zip';
  phone.files.set(phone.pickedFile, file);
  return phone;
}
const edit = (zip: { content: string }, change: (entries: Record<string, string>) => void) => {
  const data = JSON.parse(zip.content.slice(2));
  change(data.entries);
  return { content: `PK${JSON.stringify(data)}`, lastModified: 0 };
};

describe('making a backup', () => {
  it('goes from the first password to a checked file in the chosen folder', async () => {
    const phone = phoneWith(2);
    phone.pickedFolder = FOLDER;
    const app = await launch(phone);
    await app.tap('Backup');
    app.screen.getByText('None yet');
    app.screen.getByText('2 activities are only on this phone.');
    expect(has(app, 'Make new password')).toBe(false);

    await app.tap('Make backup');
    app.screen.getByText(en.password.once);
    const shown = (app.screen.getByText(SHOWN).props.children as string).replaceAll('\n', '');
    await app.tap('Copy');
    expect(phone.clipboard).toEqual({ text: shown, isSensitive: true });
    expect(has(app, 'Copied')).toBe(true);
    const password = await confirmPassword(app);
    expect(password).toBe(shown);

    app.screen.getByText('Your backup with 2 activities is ready. Where do you want to save it?');
    await app.tap('Choose folder');
    app.screen.getByText('Backup made');
    app.screen.getByText('draf-back-up-2026-12-23.zip');
    app.screen.getByText(en.save.advice);

    const zip = JSON.parse(phone.files.get(SAVED)!.content.slice(2));
    expect([zip.password, zip.method]).toEqual([password, 'AES-256']);
    expect(Object.keys(zip.entries)).toEqual(['draf-back-up.json', 'run-001.json', 'run-001.gpx', 'run-002.json', 'run-002.gpx']);
    // Nothing else is left on the phone, and never more than one run was readable.
    expect([...phone.files.keys()]).toEqual([SAVED]);
    expect(Math.max(...phone.readable.map((files) => files.length))).toBe(2);

    await app.tap('Done');
    app.screen.getByText('23 December 2026');
    app.screen.getByText('All activities are in a backup.');
  });

  it('puts the same GPX file in the zip as the GPX button', async () => {
    const { phone, app, zip } = await backupOf(1);
    await app.tap('Done');
    await app.tap('Back');
    await app.tap(ACTIVITY);
    await app.tap('Download GPX');
    const [uri] = app.native.expoSharing.shareAsync.mock.calls.at(-1)!;
    expect(JSON.parse(zip.content.slice(2)).entries['run-001.gpx']).toBe(phone.files.get(uri)!.content);
  });

  it('does not continue without the right last group, and can show the password again until then', async () => {
    const phone = phoneWith(1);
    const app = await launch(phone);
    await app.tap('Backup');
    await app.tap('Make backup');
    const shown = app.screen.getByText(SHOWN).props.children as string;
    await app.tap('I have saved it');
    expect(isDisabled(app, 'Continue')).toBe(true);
    await type(app, LABEL, shown.slice(0, 5) === shown.slice(-5) ? 'AAAAA' : shown.slice(0, 5));
    expect(isDisabled(app, 'Continue')).toBe(true);
    await app.fireEvent(app.screen.getByLabelText(LABEL), 'submitEditing');
    await app.wait(0);
    app.screen.getByText('Check');
    await app.tap('Back');
    expect(app.screen.getByText(SHOWN).props.children).toBe(shown);

    await app.tap('Back');
    expect(phone.secrets.size).toBe(0);
    await app.tap('Make backup');
    expect(app.screen.getByText(SHOWN).props.children).not.toBe(shown);
  });

  it('uses the stored password for the next backup, without showing it', async () => {
    const { phone, app, password } = await backupOf(1);
    phone.pickedFolder = `${FOLDER}/2`;
    await app.tap('Done');
    await app.tap('Make backup');
    expect(sees(app, SHOWN)).toBe(false);
    await app.tap('Choose folder');
    expect(JSON.parse(phone.files.get(`${FOLDER}/2/draf-back-up-2026-12-23.zip`)!.content.slice(2)).password).toBe(password);
  });

  it('makes a new password when the protected storage lost the old one', async () => {
    const { phone, app } = await backupOf(1);
    phone.secrets.clear();
    await app.tap('Done');
    await app.tap('Make backup');
    app.screen.getByText(SHOWN);
  });

  it('makes no backup when the password cannot be stored', async () => {
    const phone = phoneWith(1);
    phone.secretsBroken = true;
    const app = await launch(phone);
    await makeFirst(app);
    app.screen.getByText(en.password.saveFailed);
    expect(phone.files.size).toBe(0);
  });

  it('warns before a new password, and then goes straight on to a new backup', async () => {
    const { phone, app, password } = await backupOf(1);
    await app.tap('Done');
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
    app.screen.getByText('Your backup with 1 activity is ready. Where do you want to save it?');
  });

  const missing = (phone: Phone) => createSqlRunStore(phone.db).backupState().missing;

  it('does not count when the user cancels, the folder cuts the file off, or making it fails', async () => {
    const phone = phoneWith(1);
    const app = await launch(phone);
    await makeFirst(app);
    await app.tap('Choose folder');
    app.screen.getByText('Save');
    expect(sees(app, en.save.failed)).toBe(false);

    phone.pickedFolder = FOLDER;
    phone.folderCutsAt = 100;
    await app.tap('Choose folder');
    app.screen.getByText(en.save.failed);
    expect(sees(app, en.save.folderHint) || sees(app, en.save.shareHint)).toBe(false);
    expect(phone.files.has(SAVED)).toBe(false);
    expect(missing(phone)).toBe(1);

    await app.tap('Back');
    phone.zipFails = true;
    await app.tap('Make backup');
    app.screen.getByText(en.backup.makeFailed);
    expect([missing(phone), phone.files.size]).toEqual([1, 0]);

    phone.zipFails = false;
    await app.tap('Make backup');
    app.screen.getByText('Save');
  });

  it('asks after sharing, and counts only after a yes', async () => {
    const phone = phoneWith(1);
    const app = await launch(phone);
    await makeFirst(app);
    await app.tap('Share');
    const [uri, options] = app.native.expoSharing.shareAsync.mock.calls.at(-1)!;
    expect(options).toMatchObject({ mimeType: 'application/zip' });
    app.screen.getByText('Backup saved?');
    await app.tap('No');
    expect(missing(phone)).toBe(1);
    await app.tap('Share');
    await app.tap('Yes, saved');
    app.screen.getByText('Backup made');
    expect(missing(phone)).toBe(0);
    expect(phone.files.has(uri)).toBe(true); // the other app may still be reading it
  });

  it('keeps a shared zip for the other app after "Nee" and going back, and after saving it as well', async () => {
    const phone = phoneWith(1);
    phone.pickedFolder = FOLDER;
    const app = await launch(phone);
    await makeFirst(app);
    await app.tap('Share');
    await app.tap('No');
    await app.tap('Back');
    const shared = () => app.native.expoSharing.shareAsync.mock.calls.map(([uri]) => phone.files.has(uri));
    expect(shared()).toEqual([true]);
    await app.tap('Make backup');
    await app.tap('Share');
    await app.tap('No');
    await app.tap('Choose folder');
    app.screen.getByText('Backup made');
    expect(shared()).toEqual([true, true]);
  });

  it('shows the name that Android gave when the folder already has that file', async () => {
    const { phone, app, zip } = await backupOf(1);
    await app.tap('Done');
    await app.tap('Make backup');
    await app.tap('Choose folder');
    app.screen.getByText('draf-back-up-2026-12-23 (1).zip');
    expect(phone.files.get(SAVED)).toBe(zip);
  });

  it('ignores other taps and the back button while the folder picker is open', async () => {
    const phone = phoneWith(1);
    phone.pickedFolder = FOLDER;
    const app = await launch(phone);
    await makeFirst(app);
    let choose = () => {};
    phone.pickerOpen = new Promise((resolve) => { choose = resolve; });
    const before = app.native.folderPicker.opened;
    const button = app.button('Choose folder');
    await app.fireEvent.press(button);
    await app.fireEvent.press(button);
    await pressBack(app);
    app.screen.getByText('Save');
    expect(app.native.folderPicker.opened - before).toBe(1);
    choose();
    await app.wait(0);
    app.screen.getByText('Backup made');
  });

  it('shows the name without the code of the SD card', async () => {
    const phone = phoneWith(1);
    phone.pickedFolder = 'content://documents/tree/1A2B-3C4D%3A/document';
    const createFile = jest.fn();
    const app = await launch(phone);
    const { Directory, File } = app.native.expoFileSystem;
    jest.spyOn(Directory.prototype, 'createFile').mockImplementation((name: string) => {
      createFile(name);
      const file = new File(`${phone.pickedFolder}/1A2B-3C4D%3A${name}`);
      file.create();
      return file;
    });
    await makeFirst(app);
    await app.tap('Choose folder');
    expect(createFile).toHaveBeenCalledTimes(1);
    app.screen.getByText('draf-back-up-2026-12-23.zip');
  });

  it('is not possible without activities', async () => {
    const app = await launch(phoneWith(0));
    await app.tap('Backup');
    app.screen.getByText('There are no activities yet.');
    expect(isDisabled(app, 'Make backup')).toBe(true);
  });
});

describe('restoring', () => {
  it('asks for the password on a new phone, keeps it, and gives everything back', async () => {
    const { phone: old, zip, password } = await backupOf(3);
    const phone = phoneWithFile(0, zip);
    const app = await launch(phone);
    await app.tap('Backup');
    await app.tap('Restore backup');
    app.screen.getByText('draf-back-up-2026-12-23.zip');
    expect(sees(app, en.restore.wrong)).toBe(false);

    await type(app, en.restore.password, 'FOUT2');
    await app.tap('Restore');
    app.screen.getByText(en.restore.wrong);
    expect(phone.secrets.size).toBe(0);

    await type(app, en.restore.password, ` ${password.toLowerCase()} `);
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
    await app.tap('Backup');
    await app.tap('Restore backup');
    app.screen.getByLabelText('Added 0');
    app.screen.getByLabelText('Already there 3');
    expect(stored(phone)).toEqual(stored(old));
  });

  it('keeps the own password of a phone that already has one', async () => {
    const { zip, password } = await backupOf(1);
    const phone = phoneWithFile(0, zip);
    phone.secrets.set('back-up-password', 'EIGEN');
    const app = await launch(phone);
    await app.tap('Backup');
    await app.tap('Restore backup');
    await type(app, en.restore.password, password);
    await app.tap('Restore');
    app.screen.getByLabelText('Added 1');
    expect([...phone.secrets.values()]).toEqual(['EIGEN']);
  });

  it('restores the rest when one run is damaged, and says so', async () => {
    const { zip } = await backupOf(3);
    const phone = phoneWithFile(0, edit(zip, (entries) => { entries['run-002.json'] = 'DAMAGED'; }));
    phone.secrets.set('back-up-password', JSON.parse(zip.content.slice(2)).password);
    const app = await launch(phone);
    await app.tap('Backup');
    await app.tap('Restore backup');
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
    await app.tap('Backup');
    await app.tap('Restore backup');
    app.screen.getByText(en.restore[key]);
    expect(stored(phone)).toEqual(before);
    expect([...phone.files.keys()]).toEqual([phone.pickedFile]);
    expect(has(app, 'Choose another file')).toBe(true);
  });

  it('stays on the same screen when the user chooses no file', async () => {
    const app = await launch(phoneWith(1));
    await app.tap('Backup');
    await app.tap('Restore backup');
    app.screen.getByText('Last backup');
  });
});

describe('when Android makes the screen again', () => {
  it.each(['Choose folder', 'Share', 'Restore backup'])('still makes and restores backups when Android never answers: %s', async (action) => {
    const { phone, app, zip } = await backupOf(1);
    await app.tap('Done');
    if (action !== 'Restore backup') await app.tap('Make backup');
    phone.pickerOpen = new Promise(() => {});
    app.native.expoSharing.shareAsync.mockImplementationOnce(() => new Promise(() => {}));
    await app.tap(action);
    await app.recreate();
    phone.pickerOpen = null;
    phone.pickedFile = 'content://documents/document/back-up.zip';
    phone.files.set(phone.pickedFile, zip);
    await app.tap('Backup');
    await app.tap('Restore backup');
    app.screen.getByLabelText('Already there 1');
    await app.tap('Back');
    await app.tap('Make backup');
    await app.tap('Choose folder');
    app.screen.getByText('Backup made');
  });

  it('lets a new backup wait for one that is still being made', async () => {
    const { phone, app } = await backupOf(2);
    await app.tap('Done');
    let finish = () => {};
    phone.zipBusy = new Promise((resolve) => { finish = resolve; });
    phone.readable = [];
    await app.tap('Make backup');
    await app.recreate();
    await app.tap('Backup');
    await app.tap('Make backup');
    app.screen.getByText('Making backup…');
    expect(isDisabled(app, 'Back')).toBe(true);
    phone.zipBusy = null;
    finish();
    await app.wait(0);
    phone.pickedFolder = `${FOLDER}/2`;
    await app.tap('Choose folder');
    const saved = [...phone.files].filter(([uri]) => uri.startsWith(`${FOLDER}/2/`));
    expect(saved).toHaveLength(1);
    expect(Object.keys(JSON.parse(saved[0]![1].content.slice(2)).entries)).toHaveLength(5);
    // One zip after the other: the manifest and two runs, twice, with the files of one run at a time.
    expect(phone.readable.map((files) => files.length)).toEqual([1, 2, 2, 1, 2, 2]);
  });
});

describe('when a restore is still running and Android makes the screen again', () => {
  it.each(['stored', 'typed'])('a new backup waits, so that every run is restored: %s password', async (kind) => {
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
    await app.tap('Backup');
    await app.tap('Restore backup');
    if (kind === 'typed') {
      await type(app, en.restore.password, password);
      await app.tap('Restore');
    }
    app.screen.getByText('Restoring…');

    await app.recreate();
    await app.tap('Backup');
    await app.tap('Make backup');
    finish();
    await app.wait(0);
    expect(stored(phone)[0]).toHaveLength(3);
    phone.pickedFolder = `${FOLDER}/2`;
    await app.tap('Choose folder');
    app.screen.getByText('3 activities');
  });
});

describe('the start screen', () => {
  const REMINDER = '5 activities are not in a backup yet.';

  it('reminds from five runs, and "Later" hides that for a week, also after a restart', async () => {
    const phone = phoneWith(4);
    let app = await launch(phone);
    expect(has(app, 'Later')).toBe(false);
    addRuns(phone, 5, 5);
    app = await launch(phone);
    app.screen.getByText(REMINDER);
    await app.tap('Later');
    expect(sees(app, REMINDER)).toBe(false);
    jest.setSystemTime(T0 + 6 * 86_400_000);
    app = await launch(phone);
    expect(sees(app, REMINDER)).toBe(false);
    jest.setSystemTime(T0 + 8 * 86_400_000);
    app = await launch(phone);
    app.screen.getByText(REMINDER);
  });

  it('stops reminding after a confirmed backup', async () => {
    const phone = phoneWith(5);
    phone.pickedFolder = FOLDER;
    const app = await launch(phone);
    await app.tap('Make backup'); // in the reminder: opens the Backup screen
    await app.tap('Make backup');
    await confirmPassword(app);
    await app.tap('Choose folder');
    await app.tap('Done');
    await pressBack(app);
    expect(app.mode()).toBe('idle');
    expect(sees(app, REMINDER)).toBe(false);
  });

  it('has no way to the backup screen during a run', async () => {
    const app = await launch(phoneWith(5));
    await app.tap('Start');
    expect([app.mode(), has(app, 'Backup'), sees(app, REMINDER)]).toEqual(['recording', false, false]);
    await app.run(3);
    await app.tap('Pause');
    expect([app.mode(), has(app, 'Backup'), sees(app, REMINDER)]).toEqual(['paused', false, false]);
  });

  it('removes readable files that were left when the app was closed halfway', async () => {
    const phone = phoneWith(0);
    phone.files.set('file:///data/user/0/nl.draf.app/cache/backup/run-001.gpx', { content: 'x', lastModified: T0 });
    await launch(phone);
    expect(phone.files.size).toBe(0);
  });
});
