import { createSqlRunStore } from '../../src/data/sqlRunStore';
import nl from '../../src/locales/nl.json';
import { fixAt, newRun } from '../support/fixtures';
import { closeApp, launch, T0 } from '../support/launch';
import type { Phone } from '../support/native';
import { csvOf, gpxOf, points, START, tcxOf, type Row } from '../support/strava';

jest.mock('expo-location/next', () => require('../support/native').expoLocationNext);
jest.mock('expo-battery', () => require('../support/native').expoBattery);
jest.mock('expo-sqlite', () => require('../support/native').expoSqlite);
jest.mock('expo-file-system', () => require('../support/native').expoFileSystem);
jest.mock('expo-sharing', () => require('../support/native').expoSharing);
jest.mock('expo-image-picker', () => require('../support/native').expoImagePicker);
jest.mock('expo-image-manipulator', () => require('../support/native').expoImageManipulator);
jest.mock('expo-keep-awake', () => require('../support/native').expoKeepAwake);
jest.mock('react-native-zip-archive', () => require('../support/native').zipArchive);
jest.mock('expo-secure-store', () => require('../support/native').expoSecureStore);
jest.mock('expo-clipboard', () => require('../support/native').expoClipboard);
jest.mock('../../src/platform/autofill', () => require('../support/native').drafAutofill);
jest.mock('../../src/platform/gzip', () => require('../support/native').drafGzip);
jest.mock('@maplibre/maplibre-react-native', () => require('../support/native').mapLibre());
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

const PICKED = 'content://documents/document/export_1.zip';
const MB = 1024 * 1024;

beforeEach(() => { jest.useFakeTimers({ now: T0 }); });
afterEach(async () => {
  await closeApp();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

const DAY = 86_400_000;
const ROWS: Row[] = [
  { id: '1', name: 'Weg', file: 'activities/1.tcx.gz', gear: 'Merk Model', tags: 'running|race', media: 'media/a.jpg|media/b.jpg|media/c.jpg|media/d.jpg' },
  { id: '2', name: 'Bos', date: '19 dec 2026, 08:00:00', file: 'activities/2.gpx', tags: 'running|offroad|commute' },
  { id: '3', name: 'Bad', date: '18 dec 2026, 08:00:00', kind: 'Zwemmen', elapsed: '1800', metres: '1500.0' },
];
const ENTRIES = {
  'activities/1.tcx.gz': `GZ${tcxOf([points(0, 40)])}`, 'activities/2.gpx': gpxOf([points(0, 40)], START - DAY),
  'media/a.jpg': 'original a', 'media/b.jpg': 'original b', 'media/c.jpg': 'original c', 'media/d.jpg': 'original d', 'comments.csv': 'x',
};

function dutchPhone(rows: Row[] | string = ROWS, entries: Record<string, string> = ENTRIES, folder = ''): Phone {
  const phone: Phone = jest.requireActual('../support/native').newPhone();
  phone.language = 'nl_NL';
  phone.pickedFile = PICKED;
  const files = { 'activities.csv': typeof rows === 'string' ? rows : csvOf(rows), ...entries };
  const zip = { password: null, method: null, entries: Object.fromEntries(Object.entries(files).map(([name, text]) => [folder + name, text])) };
  phone.files.set(PICKED, { content: `PK${JSON.stringify(zip)}`, lastModified: T0 });
  return phone;
}

type App = Awaited<ReturnType<typeof launch>>;
const sees = (app: App, text: string | RegExp) => app.screen.queryByText(text) !== null;
const box = (app: App, name: string | RegExp) => app.screen.getByRole('checkbox', { name });
const isChecked = (app: App, name: string | RegExp) => box(app, name).props.accessibilityState.checked as boolean;
const toggle = async (app: App, name: string | RegExp) => { await app.fireEvent.press(box(app, name)); };
const runs = (phone: Phone) => createSqlRunStore(phone.db).listFinished();
const count = (app: App, label: string) => app.screen.getByLabelText(new RegExp(`^${label} `)).props.accessibilityLabel as string;
/** What the import keeps on the phone for a while. */
const leftovers = (phone: Phone) => [...phone.files.keys()].filter((uri) => uri !== PICKED && !uri.includes('/images/'));

async function openPage(phone: Phone): Promise<App> {
  const app = await launch(phone);
  await app.tap(nl.settings.title);
  await app.tap(/^Importeren uit Strava, /);
  return app;
}
async function openPreview(phone: Phone): Promise<App> {
  const app = await openPage(phone);
  await app.tap(nl.strava.choose);
  await app.wait(10);
  return app;
}
async function confirm(app: App) {
  await app.tap(/^\S+ activiteit(en)? importeren$/);
  await app.tap('Importeren');
  await app.wait(1000);
}

it('is only in the settings in Dutch, and says that it is a beta', async () => {
  const phone = dutchPhone();
  const app = await launch(phone);
  await app.tap(nl.settings.title);
  app.screen.getByRole('button', { name: 'Importeren uit Strava, Bèta. Neem je oude activiteiten mee' });
  phone.language = 'en_US';
  const english = await launch(phone);
  await english.tap('Settings');
  expect(english.screen.queryByText(/Strava/)).toBeNull();
});

it('explains to make an export first, and goes there and back', async () => {
  const app = await openPage(dutchPhone());
  expect([sees(app, nl.strava.beta), sees(app, nl.strava.first), sees(app, nl.strava.firstCloud)]).toEqual([true, true, true]);
  await app.tap(nl.strava.toExport);
  expect(sees(app, nl.strava.first)).toBe(false);
  await app.back();
  expect(sees(app, nl.strava.first)).toBe(true);
  await app.back();
  app.button(/^Importeren uit Strava, /);
});

it('imports everything after a preview and a confirmation', async () => {
  const phone = dutchPhone();
  const app = await openPreview(phone);
  expect([count(app, 'Worden toegevoegd'), count(app, 'Foto’s')]).toEqual(['Worden toegevoegd 3', 'Foto’s 3']);
  expect([/^Hardloopsessie, Wordt Hardlopen/, /^Hardloopsessie, offroad, Wordt Trail/, /^Zwemmen, /, /^Merk Model, Schoenen · Nieuw, 1$/, /^Wedstrijd, Bestaat al, 1$/, /^Woon-werkverkeer, Nieuw, 1$/]
    .map((name) => isChecked(app, name))).toEqual(Array(6).fill(true));
  expect(runs(phone)).toEqual([]);

  await app.tap('3 activiteiten importeren');
  expect([sees(app, '3 activiteiten importeren?'), sees(app, nl.strava.confirmText), sees(app, 'Foto’s: 3. Nieuwe uitrusting: 1. Nieuwe labels: 1.')]).toEqual([true, true, true]);
  expect(runs(phone)).toEqual([]);
  await app.tap('Importeren');
  await app.wait(1000);

  expect(sees(app, nl.strava.done)).toBe(true);
  expect(['Toegevoegd', 'Overgeslagen', 'Niet gelukt'].map((label) => count(app, label))).toEqual(['Toegevoegd 3', 'Overgeslagen 0', 'Niet gelukt 0']);
  expect(runs(phone).map(({ id, type, name, labels, gear }) => [id, type, name, labels, gear?.name])).toEqual([
    ['strava-1', 'road', 'Weg', ['draf:race'], 'Merk Model'], ['strava-2', 'trail', 'Bos', ['Woon-werkverkeer'], undefined], ['strava-3', 'swimming', 'Bad', [], undefined],
  ]);
  // The zone of the phone, on that day.
  expect(runs(phone).map(({ utcOffsetMin }) => utcOffsetMin)).toEqual([330, 330, 330]);
  expect(app.native.keptImages()).toEqual(['a', 'b', 'c']);
  expect(leftovers(phone)).toEqual([]);
  expect(phone.screenOn).toBe(false);

  await app.tap(nl.restore.toList);
  await app.fireEvent.press(app.screen.getByText('Bad'));
  await app.wait(0);
  // Without GPS there is a distance too.
  expect(app.screen.getByLabelText(/^Afstand 1,50/)).toBeTruthy();
  expect([sees(app, nl.activity.noRouteText), sees(app, nl.activity.noPointsText)]).toEqual([true, false]);
});

it('imports without what was turned off, and follows the chosen types', async () => {
  const phone = dutchPhone();
  const app = await openPreview(phone);
  await toggle(app, /^Zwemmen, /);
  await toggle(app, /^Hardloopsessie, offroad/);
  expect(count(app, 'Worden toegevoegd')).toBe('Worden toegevoegd 1');
  expect(app.screen.queryByRole('checkbox', { name: /^Woon-werkverkeer/ })).toBeNull();
  await toggle(app, /^Merk Model/);
  await toggle(app, /^Wedstrijd/);
  await toggle(app, /^Hardloopsessie, Wordt/);
  expect(app.button('0 activiteiten importeren').props.accessibilityState.disabled).toBe(true);
  await toggle(app, /^Hardloopsessie, Wordt/);
  expect(isChecked(app, /^Merk Model/)).toBe(false);
  await confirm(app);
  expect(runs(phone).map(({ id, labels, gear }) => [id, labels, gear])).toEqual([['strava-1', [], null]]);
  expect(createSqlRunStore(phone.db).listGear()).toEqual([]);
});

it('gives a whole row the type that is chosen in the preview, and new gear the kind that follows', async () => {
  const ride = { kind: 'Fietsrit', gear: 'Oude fiets', bike: '12.0' };
  const phone = dutchPhone([
    { ...ride, id: '1' }, { ...ride, id: '2', date: '19 dec 2026, 08:00:00' }, { id: '3', kind: 'Fietsrit', name: 'MTB', date: '18 dec 2026, 08:00:00' },
  ]);
  const app = await openPreview(phone);
  isChecked(app, 'Fietsrit, mountainbike, Wordt Mountainbiken, 1');
  isChecked(app, /^Oude fiets, Fiets · Nieuw/);
  await app.tap('Fietsrit: ander type kiezen, nu Fietsen');
  expect(sees(app, '2 activiteiten krijgen dit type in Draf.')).toBe(true);
  await app.fireEvent.press(app.screen.getByRole('radio', { name: 'Mountainbiken' }));
  await app.tap(nl.strava.typeDone);
  expect(app.screen.queryByRole('radio', { name: 'Mountainbiken' })).toBeNull();
  // The check did not change.
  expect(isChecked(app, 'Fietsrit, Wordt Mountainbiken, 2')).toBe(true);
  isChecked(app, /^Oude fiets, Mountainbike · Nieuw/);
  await confirm(app);
  expect(runs(phone).map(({ type }) => type)).toEqual(Array(3).fill('mountainbiking'));
  expect(createSqlRunStore(phone.db).listGear()).toMatchObject([{ name: 'Oude fiets', kind: 'mountainbike', count: 2 }]);
});

it('goes back from the confirmation and the preview without a change', async () => {
  const phone = dutchPhone();
  const app = await openPreview(phone);
  await app.tap('3 activiteiten importeren');
  await app.fireEvent.press(app.screen.getAllByRole('button', { name: 'Annuleren' }).at(-1)!);
  expect(sees(app, nl.strava.confirmText)).toBe(false);
  await app.back();
  expect(sees(app, nl.strava.first)).toBe(true);
  expect([runs(phone), leftovers(phone)]).toEqual([[], []]);
});

it('adds nothing after cancelling halfway, and the back button does not leave', async () => {
  const phone = dutchPhone();
  const app = await openPreview(phone);
  let goOn = () => {};
  phone.shrinking = new Promise((done) => { goOn = done; });
  await app.tap('3 activiteiten importeren');
  await app.tap('Importeren');
  await app.wait(100);
  expect([sees(app, nl.strava.importing), phone.screenOn]).toEqual([true, true]);
  await app.back();
  expect(sees(app, nl.strava.importing)).toBe(true);
  await app.tap(nl.strava.stop);
  expect(sees(app, nl.strava.cancelling)).toBe(true);
  goOn();
  await app.wait(1000);
  expect(sees(app, nl.strava.first)).toBe(true);
  expect([runs(phone), app.native.keptImages(), leftovers(phone), phone.screenOn]).toEqual([[], [], [], false]);
  expect(phone.db.getAllSync('SELECT * FROM restoring', [])).toEqual([]);
});

it('skips what is on the phone, and tells why', async () => {
  const phone = dutchPhone();
  const store = createSqlRunStore(phone.db);
  store.createRun(newRun({ startedAt: START - DAY }));
  store.appendFix('run-1', 0, { ...fixAt(0, 0), t: START - DAY });
  store.finish('run-1', START - DAY + 60_000, { elapsedMs: 60_000, distanceM: 10, pointCount: 1 });
  let app = await openPreview(phone);
  expect([count(app, 'Worden toegevoegd'), count(app, 'Ook met Draf opgenomen')]).toEqual(['Worden toegevoegd 2', 'Ook met Draf opgenomen 1']);
  await confirm(app);
  expect(count(app, 'Overgeslagen')).toBe('Overgeslagen 1');
  app = await openPreview(phone);
  expect([count(app, 'Worden toegevoegd'), count(app, 'Al geïmporteerd'), sees(app, nl.strava.nothingNew)]).toEqual(['Worden toegevoegd 0', 'Al geïmporteerd 2', true]);
  expect(app.button('0 activiteiten importeren').props.accessibilityState.disabled).toBe(true);
});

it('warns when gear already has a starting distance', async () => {
  const phone = dutchPhone();
  createSqlRunStore(phone.db).saveGear({ id: 'g', kind: 'shoes', name: 'Merk Model', startKm: 1200 }, 1);
  const app = await openPreview(phone);
  expect(isChecked(app, 'Merk Model, Schoenen · Bestaat al, 1')).toBe(true);
  expect(sees(app, /“Merk Model” heeft al een beginstand van 1\.200 km/)).toBe(true);
  await confirm(app);
  expect(createSqlRunStore(phone.db).listGear()).toMatchObject([{ id: 'g', startKm: 1200, count: 1 }]);
});

it('goes on after damaged and missing files, and counts them', async () => {
  const app = await openPreview(dutchPhone(ROWS, { ...ENTRIES, 'activities/1.tcx.gz': 'broken', 'media/a.jpg': 'original a' }));
  await confirm(app);
  expect([count(app, 'Toegevoegd'), count(app, 'Niet gelukt'), sees(app, nl.strava.failedOne)]).toEqual(['Toegevoegd 2', 'Niet gelukt 1', true]);
  await closeApp();
  const { 'activities/2.gpx': _, ...entries } = ENTRIES;
  const other = await openPreview(dutchPhone(ROWS, { ...entries, 'media/a.jpg': 'original broken', 'media/b.jpg': 'DAMAGED' }));
  await confirm(other);
  expect([count(other, 'Toegevoegd'), count(other, 'Niet gelukt'), sees(other, '2 foto’s zijn beschadigd en niet toegevoegd.')]).toEqual(['Toegevoegd 2', 'Niet gelukt 1', true]);
  expect(other.native.keptImages()).toEqual(['c']);
});

it('leaves out files that are far too large, and gives the limit to the unpacker', async () => {
  const phone = dutchPhone(ROWS, { ...ENTRIES, 'activities/2.gpx': `HUGE ${ENTRIES['activities/2.gpx']}`, 'media/a.jpg': 'HUGE original a' });
  const app = await openPreview(phone);
  const gunzip = jest.spyOn(app.native.drafGzip, 'gunzip');
  await confirm(app);
  expect([count(app, 'Toegevoegd'), count(app, 'Niet gelukt'), app.native.keptImages()]).toEqual(['Toegevoegd 2', 'Niet gelukt 1', ['b', 'c']]);
  expect(gunzip.mock.calls.map(([, , limit]) => limit)).toEqual([40 * MB]);
});

it('counts rows that cannot be read, and gives the other tags a Dutch label', async () => {
  const phone = dutchPhone([{ id: '1', tags: 'long_run|workout' }, { id: '2', tags: 'with_pet|for_a_cause|recovery', date: '1 dec 2026, 08:00:00' }, { id: 'x' }]);
  const app = await openPreview(phone);
  expect(count(app, 'Niet leesbaar')).toBe('Niet leesbaar 1');
  await confirm(app);
  expect(count(app, 'Niet gelukt')).toBe('Niet gelukt 1');
  expect(runs(phone).map(({ labels }) => [...labels].sort())).toEqual([['Lange duurloop', 'Workout'], ['Met huisdier', 'Voor een goed doel', 'draf:recovery']]);
});

it('stops when the storage gets full while a route is unpacked', async () => {
  const phone = dutchPhone();
  const app = await openPreview(phone);
  // Only full as long as the part that was unpacked is there.
  const isPartThere = () => [...phone.files.keys()].some((uri) => uri.endsWith('.tcx'));
  Object.defineProperty(phone, 'freeSpace', { get: () => (isPartThere() ? MB : 1e12) });
  jest.spyOn(app.native.drafGzip, 'gunzip').mockImplementation(async (_, target) => { target.writeSync('half'); throw new Error('ENOSPC'); });
  await confirm(app);
  expect(sees(app, nl.restore.noSpace)).toBe(true);
  expect([runs(phone), leftovers(phone)]).toEqual([[], []]);
});

it('counts the room in the database, and sees room that was made in the meantime', async () => {
  const phone = dutchPhone();
  phone.freeSpace = 60 * MB;
  const app = await openPreview(phone);
  const isOff = () => app.button(/activiteiten importeren$/).props.accessibilityState.disabled as boolean;
  expect(isOff()).toBe(true);
  phone.freeSpace = 1e12;
  await toggle(app, /^Zwemmen, /);
  expect(isOff()).toBe(false);

  phone.freeSpace = 60 * MB;
  jest.spyOn((require('../../src/platform/recorder') as typeof import('../../src/platform/recorder')).store, 'reusableSpace').mockReturnValue(500 * MB);
  await toggle(app, /^Zwemmen, /);
  expect(isOff()).toBe(false);
  expect(sees(app, /Vrij op je telefoon: 560 MB/)).toBe(true);
});

describe('halfway', () => {
  /** The import waits at the first photo. */
  async function halfway(phone: Phone) {
    const app = await openPreview(phone);
    let goOn = () => {};
    phone.shrinking = new Promise((done) => { goOn = done; });
    await app.tap('3 activiteiten importeren');
    await app.tap('Importeren');
    await app.wait(100);
    return { app, goOn: async () => { goOn(); await app.wait(1000); } };
  }

  it('keeps no unpacked routes', async () => {
    const phone = dutchPhone();
    const { goOn } = await halfway(phone);
    expect(leftovers(phone).filter((uri) => uri.includes('activities'))).toEqual([]);
    await goOn();
  });

  it.each([
    ['the storage is full', (phone: Phone) => { phone.freeSpace = MB; phone.unpackFails = true; }, nl.restore.noSpace],
    ['the copy of the zip is gone', (phone: Phone) => { leftovers(phone).filter((uri) => uri.endsWith('.zip')).forEach((uri) => phone.files.delete(uri)); }, nl.restore.unreadable],
  ])('stops and adds nothing when %s', async (_, happens, message) => {
    const phone = dutchPhone();
    const { app, goOn } = await halfway(phone);
    happens(phone);
    await goOn();
    expect(sees(app, message)).toBe(true);
    expect([runs(phone), app.native.keptImages(), leftovers(phone)]).toEqual([[], [], []]);
  });
});

it('cleans up after the start what a large import left behind', async () => {
  const phone = dutchPhone();
  const store = createSqlRunStore(phone.db);
  for (let i = 0; i < 101; i++) store.addRestored({ run: { ...newRun({ id: `strava-${i}` }), status: 'finished', endedAt: T0, elapsedMs: 1, distanceM: 0, movingS: null, pointCount: 0, name: null, description: null, labels: [] }, segments: [] });
  const app = await launch(phone);
  await app.wait(1000);
  expect(['restoring', 'runs'].map((table) => phone.db.getAllSync(`SELECT * FROM ${table}`, []))).toEqual([[], []]);
});

it('can be cancelled while the zip opens', async () => {
  const phone = dutchPhone();
  const app = await openPage(phone);
  let goOn = () => {};
  const copy = jest.spyOn(app.native.expoFileSystem.File.prototype, 'copy').mockImplementation(async () => { await new Promise<void>((done) => { goOn = done; }); throw new Error('copy'); });
  await app.tap(nl.strava.choose);
  expect(sees(app, nl.strava.opening)).toBe(true);
  await app.back();
  expect(sees(app, nl.strava.cancelling)).toBe(true);
  goOn();
  await app.wait(10);
  expect(sees(app, nl.strava.first)).toBe(true);
  copy.mockRestore();
  await app.tap(nl.strava.choose);
  await app.wait(10);
  app.button('3 activiteiten importeren');
});

it('shows no preview when the zip opened after cancelling', async () => {
  const phone = dutchPhone();
  const app = await openPage(phone);
  const { prototype } = app.native.expoFileSystem.File;
  const real = prototype.copy;
  let goOn = () => {};
  jest.spyOn(prototype, 'copy').mockImplementation(async function (this: InstanceType<typeof app.native.expoFileSystem.File>, to) {
    await new Promise<void>((done) => { goOn = done; });
    await real.call(this, to);
  });
  await app.tap(nl.strava.choose);
  await app.tap(nl.strava.cancel);
  goOn();
  await app.wait(10);
  expect([sees(app, nl.strava.first), sees(app, nl.strava.previewTitle), leftovers(phone)]).toEqual([true, false, []]);
});

it('reads a zip with everything in one folder', async () => {
  const phone = dutchPhone(ROWS, ENTRIES, 'strava_export/');
  await confirm(await openPreview(phone));
  expect(runs(phone)).toHaveLength(3);
});

it.each([
  ['another zip', () => { const phone = dutchPhone(); phone.files.set(PICKED, { content: 'PK{"password":null,"method":null,"entries":{"draf.json":"{}"}}', lastModified: T0 }); return phone; }, nl.strava.notStrava],
  ['something else', () => { const phone = dutchPhone(); phone.files.set(PICKED, { content: 'text', lastModified: T0 }); return phone; }, nl.strava.notStrava],
  ['a damaged zip', () => { const phone = dutchPhone(); phone.files.set(PICKED, { content: 'PK{"pass', lastModified: T0 }); return phone; }, nl.restore.unreadable],
  ['a list that is far too large', () => dutchPhone(`HUGE ${csvOf(ROWS)}`), nl.restore.unreadable],
  ['an export in English', () => dutchPhone('Activity ID,Activity Date\n1,"May 1, 2026, 1:00:00 PM"'), nl.strava.language],
])('refuses %s', async (_, phoneOf, message) => {
  const phone = phoneOf();
  const app = await openPreview(phone);
  expect(sees(app, message)).toBe(true);
  app.button(nl.restore.other);
  expect([runs(phone), leftovers(phone)]).toEqual([[], []]);
  await app.back();
  expect(sees(app, nl.strava.first)).toBe(true);
});

it('does not start with too little storage', async () => {
  const phone = dutchPhone();
  const app = await openPreview(phone);
  await app.back();
  phone.freeSpace = 60 * MB;
  await app.tap(nl.strava.choose);
  await app.wait(10);
  expect(sees(app, /^Er is te weinig opslagruimte\. De import heeft ongeveer 1\d\d MB nodig, en er is 60 MB vrij/)).toBe(true);
  expect(app.button('3 activiteiten importeren').props.accessibilityState.disabled).toBe(true);
});

it('stays on the explanation when no file is chosen', async () => {
  const phone = dutchPhone();
  phone.pickedFile = null;
  expect(sees(await openPreview(phone), nl.strava.first)).toBe(true);
});

it('stops when Android makes the screen again', async () => {
  const phone = dutchPhone();
  const app = await openPreview(phone);
  let goOn = () => {};
  phone.shrinking = new Promise((done) => { goOn = done; });
  await app.tap('3 activiteiten importeren');
  await app.tap('Importeren');
  await app.wait(100);
  await app.recreate();
  // Chosen for another activity in the meantime, and not saved yet.
  const chosen = `${app.native.DOCUMENTS}/images/chosen.jpg`;
  phone.files.set(chosen, { content: 'x', lastModified: Date.now() });
  goOn();
  await app.wait(1000);
  expect([runs(phone), leftovers(phone), phone.files.has(chosen)]).toEqual([[], [], true]);
});
