import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { createSqlRunStore, type SqlDriver } from '../../src/data/sqlRunStore';
import { openDb } from './nodeSqlite';

/**
 * Stands in for the native packages the app uses, so that the UI tests run the real screens, controller
 * and store. A Phone survives restarts of the app; everything else in this file is per process.
 */
export type Phone = {
  db: SqlDriver & { close(): void };
  /** uri -> file. */
  files: Map<string, { content: string; lastModified: number }>;
  /** Notification text of the foreground service, or null when it is off. */
  notification: string | null;
  /** The app keeps the screen on. */
  screenOn: boolean;
  /** Like the Android module: it only sets the screen when the first tag comes or the last one goes. */
  awakeTags: Set<string>;
  /** Writing a file takes until this is done. */
  writing?: Promise<void>;
  /** The language of the phone, as Android writes it. */
  language: string;
  location: 'full' | 'reduced' | 'notGranted';
  notificationsAllowed: boolean;
  /** Android may stop the app to save battery. */
  batteryLimited: boolean;
  /** What the user answers when the app asks for a permission. */
  answers: { location?: Phone['location']; notificationsAllowed?: boolean };
  servicesOn: boolean;
  /** What the user answers when the app asks to turn on location services. */
  turnsServicesOn: boolean;
  /** Android refuses a request for GPS at once. */
  watchRefused: boolean;
  /** Google Play services accept a request for GPS, but report an error a moment later. */
  watchFails: boolean;
  /** Options of every call that started or changed the background session. */
  sessions: { notificationTitle?: string; notificationBody?: string; stopOnTaskRemoved?: boolean }[];
  /** How long the service needs to stop, and until when it is busy with that. */
  stopTakesMs: number;
  stoppingUntil: number;
  /** Android's protected storage. */
  secrets: Map<string, string>;
  secretsBroken: boolean;
  clipboard: { text: string; isSensitive: boolean } | null;
  /** What the user chooses in the file picker; null cancels. */
  pickedFile: string | null;
  freeSpace: number;
  zipFails: boolean;
  /** Unpacking and copying a picked file fail. */
  unpackFails: boolean;
  copyFails: boolean;
  /** The share folder cannot be used. */
  moveFails: boolean;
  /** Changing the notification takes until this is resolved. */
  notificationBusy: Promise<void> | null;
  /** The file picker stays open until this is resolved. */
  pickerOpen: Promise<void> | null;
  /** Unpacking a file takes until this is resolved. */
  unpackBusy: Promise<void> | null;
  /** Making a zip takes until this is resolved. */
  zipBusy: Promise<void> | null;
  /** What the runner chooses in the photo picker; null cancels. 'broken' cannot be read, and 'cut' does not fit on the phone. */
  photos: string[] | null;
  /** The photo picker stays open, or making the smaller copies takes, until this is resolved. */
  photosOpen: Promise<void> | null;
  shrinking: Promise<void> | null;
  /** What Draf asked of the photo picker, and of the package that makes the smaller copy. */
  picks: object[];
  shrinks: { load: object | undefined; save: object }[];
  /** What Android heard about a form with a password, with the fields that were on the screen at that moment. */
  autofill: { action: 'commit' | 'cancel'; fields: string[] }[];
  /** Names of readable files at every moment that a zip was made or read. */
  readable: string[][];
};

/** A phone on which the app was never opened. */
export const freshPhone = (): Phone => ({
  db: openDb(':memory:'), files: new Map(), notification: null, screenOn: false, awakeTags: new Set(), language: 'en_US',
  location: 'full', notificationsAllowed: true, batteryLimited: true, answers: {}, servicesOn: true, turnsServicesOn: false,
  watchRefused: false, watchFails: false, sessions: [], stopTakesMs: 0, stoppingUntil: 0,
  secrets: new Map(), secretsBroken: false, clipboard: null, pickedFile: null, moveFails: false, notificationBusy: null,
  freeSpace: 1e12, zipFails: false, unpackFails: false, copyFails: false, pickerOpen: null, zipBusy: null, unpackBusy: null, readable: [], autofill: [],
  photos: null, photosOpen: null, shrinking: null, picks: [], shrinks: [],
});

/** A phone on which the onboarding is over. */
export const newPhone = (): Phone => {
  const phone = freshPhone();
  createSqlRunStore(phone.db).finishOnboarding();
  return phone;
};

/** The values of the fields that are marked for a password manager, by kind. */
export const autofillFields = (): string[] => {
  const { screen } = require('@testing-library/react-native/pure') as typeof import('@testing-library/react-native/pure');
  return screen.root === null ? [] : screen.root.queryAll((node) => node.props.importantForAutofill === 'yes', { includeSelf: true })
    .map(({ props }) => `${props.autoComplete}: ${props.value}`);
};

let phone: Phone;
export const usePhone = (p: Phone) => { phone = p; };

type Listeners = { onPosition: (p: object) => void; onError?: (e: { code: string; message: string }) => void };
const watchers = new Set<Watcher>();

class Watcher {
  on = true;
  paused = false;
  /** The interval in use; a new one only counts after restart(). */
  interval = 0;
  restarts = 0;
  private stagedInterval = 0;
  constructor(readonly listeners: Listeners) { watchers.add(this); }
  withInterval(seconds: number) { this.stagedInterval = seconds; return this; }
  withProfile() { return this; }
  // As in WatchPosition.kt: a refused watcher is off but not paused, so Android or a restart can switch it on later.
  private update() {
    this.on = !this.paused && !phone.watchRefused;
    // As in GmsLocationProvider.kt. The delay keeps an endless series of restarts visible instead of hanging the test.
    if (this.on && phone.watchFails) setTimeout(() => { if (this.on) this.fail(); }, 50);
    return this.on || this.paused;
  }
  /** GPS stops with an error; the watcher is then no longer subscribed. */
  fail(code = 'ERR_WATCH') {
    this.on = false;
    this.listeners.onError?.({ code, message: '' });
  }
  pause() { this.paused = true; this.update(); }
  resume() { this.paused = false; return this.update(); }
  restart() {
    this.restarts++;
    this.interval = this.stagedInterval;
    return this.update();
  }
  status() { return { isPaused: this.paused, isSubscribed: this.on }; }
  dispose() { this.on = false; watchers.delete(this); }
}

/** Active watchers; more than one means that a watcher leaked. */
export const activeWatchers = () => [...watchers].filter((w) => w.on);

/** Watchers that are on, or that go on by themselves as soon as Android allows it. */
export const unpausedWatchers = () => [...watchers].filter((w) => !w.paused);

/** Lets GPS stop with an error. */
export const failGps = () => activeWatchers().forEach((w) => w.fail());

const isStopping = () => Date.now() < phone.stoppingUntil;

export function sendPosition(t: number, metresNorth: number, over: object = {}) {
  activeWatchers().forEach((w) => w.listeners.onPosition({
    timestamp: t, coordinates: { latitude: -45 + metresNorth / 111195, longitude: -30 },
    horizontalAccuracy: 5, altitude: 60, mslAltitude: 12, verticalAccuracy: 5, mocked: false,
    heading: null, headingAccuracy: null, speed: null, speedAccuracy: null, ...over,
  }));
}

const noteAutofill = (action: 'commit' | 'cancel') => () => { phone.autofill.push({ action, fields: autofillFields() }); };
export const drafAutofill = { autofill: { commit: noteAutofill('commit'), cancel: noteAutofill('cancel') } };

/** Stands in for platform/gzip.ts. A file that is compressed starts with "GZ" here. */
export const drafGzip = {
  gunzip: async (source: File, target: File, maxBytes: number) => {
    const { content } = phone.files.get(source.uri)!;
    if (!content.startsWith('GZ') || content.length - 2 > maxBytes) throw new Error('gzip');
    target.writeSync(content.slice(2));
  },
};

export const expoLocationNext = {
  BackgroundSessionState: { NOT_RUNNING: 'NOT_RUNNING', PENDING: 'PENDING', PROMOTED: 'PROMOTED' },
  LocationProfile: { DEFAULT: 'default', FITNESS: 'fitness' },
  LocationAccuracy: { FULL: 'full', REDUCED: 'reduced', NOT_GRANTED: 'notGranted' },
  LocationScope: { WHEN_IN_USE: 'whenInUse', NOT_GRANTED: 'notGranted' },
  Location: {
    requestForegroundPermissions: async () => {
      phone.location = phone.answers.location ?? phone.location;
      return { granted: phone.location !== 'notGranted', accuracy: phone.location };
    },
    getForegroundPermissions: async () => ({ granted: phone.location !== 'notGranted', accuracy: phone.location }),
    requestNotificationPermissions: async () => {
      phone.notificationsAllowed = phone.answers.notificationsAllowed ?? phone.notificationsAllowed;
      return { granted: phone.notificationsAllowed };
    },
    getNotificationPermissions: async () => ({ granted: phone.notificationsAllowed }),
    hasLocationServicesEnabled: () => phone.servicesOn,
    enableLocationServices: async () => (phone.servicesOn ||= phone.turnsServicesOn),
    ensureBackgroundSessionStarted: async (o: Phone['sessions'][number]) => {
      if (isStopping()) throw new Error('the previous session is still stopping');
      await phone.notificationBusy;
      phone.sessions.push(o);
      phone.notification = o.notificationBody ?? '';
    },
    stopBackgroundSession: async () => {
      if (phone.notification !== null) phone.stoppingUntil = Date.now() + phone.stopTakesMs;
      phone.notification = null;
    },
    getBackgroundSessionStatus: () => ({
      state: isStopping() ? 'PENDING' : phone.notification === null ? 'NOT_RUNNING' : 'PROMOTED',
    }),
    watchPosition: (o: Listeners) => new Watcher(o),
  },
};

export const expoBattery = { isBatteryOptimizationEnabledAsync: async () => phone.batteryLimited };

export const expoKeepAwake = {
  activateKeepAwakeAsync: async (tag: string) => {
    if (phone.awakeTags.size === 0) phone.screenOn = true;
    phone.awakeTags.add(tag);
  },
  deactivateKeepAwake: async (tag: string) => {
    if (phone.awakeTags.delete(tag) && phone.awakeTags.size === 0) phone.screenOn = false;
  },
};

export const expoSqlite = { openDatabaseSync: () => phone.db };

const join = (parts: (string | { uri: string })[]) =>
  parts.map((p) => (typeof p === 'string' ? p : p.uri).replace(/\/$/, '')).join('/');

const nativeError = (code: string) => Object.assign(new Error(code), { code });

/** The first bytes of every JPEG, and a whole one. */
export const JPEG = '\xff\xd8';
export const jpegOf = (photo: string): string => `${JPEG}${photo}\xff\xd9`;
function contentOf(uri: string): Buffer {
  const { content } = phone.files.get(uri)!;
  return Buffer.from(content, content.startsWith(JPEG) ? 'latin1' : 'utf8');
}

class Handle {
  offset = 0;
  constructor(private readonly uri: string) {}
  readBytesSync(length: number) {
    const bytes = contentOf(this.uri).subarray(this.offset, this.offset + length);
    this.offset += bytes.length;
    return new Uint8Array(bytes);
  }
  close() {}
}

class File {
  uri: string;
  constructor(...parts: (string | { uri: string })[]) { this.uri = join(parts); }
  static async pickFileAsync() {
    await phone.pickerOpen;
    return phone.pickedFile === null ? { result: null, canceled: true } : { result: new File(phone.pickedFile), canceled: false };
  }
  get name() { return decodeURIComponent(this.uri).split('/').pop()!; }
  get exists() { return phone.files.has(this.uri); }
  get size() { return phone.files.has(this.uri) ? contentOf(this.uri).length : 0; }
  get lastModified() { return phone.files.get(this.uri)?.lastModified ?? null; }
  get modificationTime() { return this.lastModified; }
  create() { this.writeSync(''); }
  writeSync(content: string) { phone.files.set(this.uri, { content, lastModified: Date.now() }); }
  async write(content: string) { this.writeSync(content); await phone.writing; }
  async text() { return phone.files.get(this.uri)!.content; }
  async bytes() { return new Uint8Array(contentOf(this.uri)); }
  open() { return new Handle(this.uri); }
  async copy(to: File) { if (phone.copyFails) throw new Error('copy'); to.writeSync(await this.text()); }
  async move(to: File) { if (phone.moveFails) throw new Error('move'); to.writeSync(await this.text()); this.delete(); this.uri = to.uri; }
  delete() { if (!phone.files.delete(this.uri)) throw new Error('no such file'); }
}
class Directory {
  uri: string;
  constructor(...parts: (string | { uri: string })[]) { this.uri = join(parts); }
  get exists() { return true; }
  create() {}
  delete() { this.list().forEach((file) => file.delete()); }
  list() { return [...phone.files.keys()].filter((uri) => uri.startsWith(`${this.uri}/`)).map((uri) => new File(uri)); }
}
export const CACHE = 'file:///data/user/0/run.draf.app/cache';
export const DOCUMENTS = 'file:///data/user/0/run.draf.app/files';
export const expoFileSystem = {
  File, Directory, FileMode: { ReadOnly: 'r', WriteOnly: 'w' },
  Paths: { cache: new Directory(CACHE), document: new Directory(DOCUMENTS), get availableDiskSpace() { return phone.freeSpace; } },
};

/** Copies the chosen photos to the cache, as the package does. */
export const expoImagePicker = {
  launchImageLibraryAsync: async (options: { selectionLimit: number }) => {
    phone.picks.push(options);
    await phone.photosOpen;
    if (phone.photos === null) return { canceled: true, assets: null };
    return { canceled: false, assets: phone.photos.map((photo, i) => {
      const uri = `${CACHE}/ImagePicker/${phone.picks.length}-${i}.jpeg`;
      phone.files.set(uri, { content: `original ${photo}`, lastModified: Date.now() });
      return { uri };
    }) };
  },
};
let shrunk = 0;
export const expoImageManipulator = {
  SaveFormat: { JPEG: 'jpeg' },
  ImageManipulator: {
    manipulate: (uri: string, load?: object) => ({
      release: () => {},
      renderAsync: async () => {
        await phone.shrinking;
        const photo = phone.files.get(uri)!.content.replace('original ', '');
        if (photo === 'broken') throw nativeError('ERR_IMAGE');
        return {
          release: () => {},
          saveAsync: async (save: object) => {
            phone.shrinks.push({ load, save });
            const made = `${CACHE}/ImageManipulator/${++shrunk}.jpg`;
            phone.files.set(made, { content: photo === 'cut' ? `${JPEG}${photo}` : jpegOf(photo), lastModified: Date.now() });
            return { uri: made };
          },
        };
      },
    }),
  },
};

/** What is in the images that Draf keeps. */
export const keptImages = () => [...phone.files].filter(([uri]) => uri.startsWith(`${DOCUMENTS}/images/`)).map(([, { content }]) => content.slice(2, -2)).sort();

/** Readable run data in the app's own folders, except files shared with the GPX button. */
export const readableFiles = () => [...phone.files.keys()].filter((uri) => uri.startsWith(`${CACHE}/backup/`) && !uri.endsWith('.zip'));

type Zip = { password: string | null; method: string | null; entries: Record<string, string> };
const loadZip = (uri: string): Zip => {
  const content = phone.files.get(uri)?.content;
  if (content === undefined) throw nativeError('ERR_FILE_NOT_FOUND');
  try { return JSON.parse(content.slice(2)); } catch { throw nativeError('ERR_CORRUPT_ARCHIVE'); }
};
async function addToZip(files: string[], target: string, password: string | null, method: string | null) {
    await phone.zipBusy;
    if (phone.zipFails) throw nativeError('ERR_ZIP');
    phone.readable.push(readableFiles());
    const zip = phone.files.has(target) ? loadZip(target) : { password, method, entries: {} };
    for (const uri of files) zip.entries[new File(uri).name] = phone.files.get(uri)!.content;
    phone.files.set(target, { content: `PK${JSON.stringify(zip)}`, lastModified: Date.now() });
    return target;
}
function takeFromZip(zip: Zip, folder: string, name: string | undefined) {
    if (phone.unpackFails || zip.entries[name!] === 'DAMAGED') throw nativeError('ERR_UNZIP');
    new File(folder, name!).writeSync(zip.entries[name!]!);
    phone.readable.push(readableFiles());
    return folder;
}
/** Same results as react-native-zip-archive with zip4j; a zip is "PK" and JSON here. */
export const zipArchive = {
  zip: (files: string[], target: string) => addToZip(files, target, null, null),
  zipWithPassword: (files: string[], target: string, password: string, method: string) => addToZip(files, target, password, method),
  listContents: async (uri: string) => {
    const { password, entries } = loadZip(uri);
    return Object.entries(entries).map(([path, text]) => ({ path, size: text.startsWith('HUGE ') ? 1e9 : text.length, isEncrypted: password !== null }));
  },
  unzip: async (uri: string, folder: string, { entries: [name] }: { entries: string[] }) => {
    const zip = loadZip(uri);
    if (zip.password !== null) throw nativeError('ERR_WRONG_PASSWORD');
    return takeFromZip(zip, folder, name);
  },
  unzipWithPassword: async (uri: string, folder: string, password: string, [name]: string[]) => {
    await phone.unpackBusy;
    const zip = loadZip(uri);
    if (zip.password === null) throw nativeError('ERR_NOT_PASSWORD_PROTECTED');
    if (zip.password !== password) throw nativeError('ERR_WRONG_PASSWORD');
    return takeFromZip(zip, folder, name);
  },
};

export const expoSecureStore = {
  getItemAsync: async (key: string) => { if (phone.secretsBroken) throw new Error('broken'); return phone.secrets.get(key) ?? null; },
  setItemAsync: async (key: string, value: string) => { if (phone.secretsBroken) throw new Error('broken'); phone.secrets.set(key, value); },
  deleteItemAsync: async (key: string) => { phone.secrets.delete(key); },
};
export const expoClipboard = {
  setStringAsync: async (text: string, options?: { android?: { isSensitive?: boolean } }) => {
    phone.clipboard = { text, isSensitive: options?.android?.isSensitive ?? false };
    return true;
  },
};
class AESEncryptionKey {
  private constructor(readonly value: Buffer) {}
  static async generate(size: number) { return new AESEncryptionKey(randomBytes(size / 8)); }
  static async import(bytes: Uint8Array) { return new AESEncryptionKey(Buffer.from(bytes)); }
  async encoded(encoding: 'base64') { return this.value.toString(encoding); }
}
/** Real encryption in the format of expo-crypto: nonce, text and tag. */
export const expoCrypto = {
  AESEncryptionKey,
  AESSealedData: { fromCombined: (content: string) => Buffer.from(content, 'base64') },
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  digest: async (_: string, bytes: Uint8Array) => new Uint8Array(createHash('sha256').update(bytes).digest()).buffer,
  aesDecryptAsync: async (sealed: Buffer, key: AESEncryptionKey, { additionalData }: { additionalData: Uint8Array }) => {
    const cipher = createDecipheriv('aes-256-gcm', key.value, sealed.subarray(0, 12)).setAAD(additionalData).setAuthTag(sealed.subarray(-16));
    return new Uint8Array(Buffer.concat([cipher.update(sealed.subarray(12, -16)), cipher.final()]));
  },
  aesEncryptAsync: async (text: Uint8Array, key: AESEncryptionKey, options?: { additionalData?: Uint8Array }) => {
    const nonce = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key.value, nonce);
    if (options?.additionalData) cipher.setAAD(options.additionalData);
    const sealed = Buffer.concat([nonce, cipher.update(text), cipher.final(), cipher.getAuthTag()]);
    return { combined: async (encoding: 'base64') => sealed.toString(encoding) };
  },
  getRandomBytes: (count: number) => new Uint8Array(randomBytes(count)),
  getRandomValues: (array: Uint32Array) => array.map(() => randomBytes(4).readUInt32LE()),
};
export const expoSharing = {
  isAvailableAsync: async () => true,
  shareAsync: jest.fn(async (_uri: string, _options?: object) => {}),
};

type MapFeature = { geometry: { coordinates: [lon: number, lat: number][][] } };
type MapProps = {
  mapStyle: object; onDidFinishRenderingMapFully: () => void; children?: unknown;
  onRegionWillChange: (event: { nativeEvent: { userInteraction: boolean } }) => void;
  onDidFinishRenderingFrame: () => void; onDidFinishRenderingFrameFully: () => void;
};

/** The map on the screen, and what was sent with its requests. A map only exists after the module was loaded. */
export const mapState: {
  loaded: boolean;
  map: MapProps | null;
  /** The places of the start and finish marks. */
  marks: [lon: number, lat: number][];
  opened: number;
  /** Everything on it by name: lines, and marks with what is drawn there. */
  sources: Record<string, MapFeature[]>;
  markers: Record<string, [lon: number, lat: number]>;
  /** Where the camera started, and every place it was sent to. */
  view: { center: [number, number]; zoom: number } | null;
  jumps: [lon: number, lat: number][];
  headers: { name: string; value: string }[];
  log: ((event: { level: string; tag: string; message: string }) => boolean) | null;
  /** How many listen to the log. Without any, nothing arrives. */
  listening: number;
  /** Pictures of the map that were asked for, and how each of them ends. */
  pictures: { mapStyle: object; center: [number, number]; zoom: number; width: number; height: number; output: string; finish: (uri: string) => void }[];
} = { loaded: false, map: null, marks: [], opened: 0, sources: {}, markers: {}, view: null, jumps: [], headers: [], log: null, listening: 0, pictures: [] };

const createMapLibre = () => {
  mapState.loaded = true;
  const React: typeof import('react') = require('react');
  const { View } = require('react-native') as typeof import('react-native');
  return {
    __esModule: true,
    LogManager: { onLog: (handler: typeof mapState.log) => { mapState.log = handler; }, setLogLevel: () => {},
      start: () => { mapState.listening++; }, stop: () => { mapState.listening--; } },
    StaticMapImageManager: {
      createImage: (options: Omit<(typeof mapState.pictures)[number], 'finish'>) =>
        new Promise<string>((finish) => { mapState.pictures.push({ ...options, finish }); }),
    },
    TransformRequestManager: { addHeader: (header: { name: string; value: string }) => mapState.headers.push(header) },
    Map: (props: MapProps) => {
      const own = React.useRef(props);
      own.current = props;
      React.useEffect(() => {
        mapState.opened++;
        // Another map may already be on the next page.
        return () => { if (mapState.map === own.current) mapState.map = null; };
      }, []);
      mapState.map = props;
      mapState.marks = [];
      return React.createElement(View, { testID: 'map' }, props.children as never);
    },
    Camera: ({ ref, initialViewState }: { ref?: import('react').Ref<object>; initialViewState: never }) => {
      React.useImperativeHandle(ref, () => ({ jumpTo: ({ center }: { center: [number, number] }) => mapState.jumps.push(center) }));
      mapState.view ??= initialViewState;
      return null;
    },
    GeoJSONSource: ({ id, data, children }: { id: string; data: { features: MapFeature[] } | MapFeature; children: never }) => {
      mapState.sources[id] = 'features' in data ? data.features : [data];
      return children;
    },
    Layer: ({ id }: { id: string }) => React.createElement(View, { testID: `layer-${id}` }),
    Marker: ({ id, lngLat, children }: { id?: string; lngLat: [number, number]; children: never }) => {
      mapState.marks.push(lngLat);
      if (id === undefined) return null;
      mapState.markers[id] = lngLat;
      return React.createElement(View, { testID: `marker-${id}` }, children);
    },
  };
};
let mapLibreModule: ReturnType<typeof createMapLibre> | null = null;
/** Made on first use, as jest.mock asks for it when the app imports the package. */
export const mapLibre = () => (mapLibreModule ??= createMapLibre());
