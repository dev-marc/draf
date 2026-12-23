import type { SqlDriver } from '../../src/data/sqlRunStore';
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
  location: 'full' | 'reduced' | 'notGranted';
  notificationsAllowed: boolean;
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
};

export const newPhone = (): Phone => ({
  db: openDb(':memory:'), files: new Map(), notification: null,
  location: 'full', notificationsAllowed: true, servicesOn: true, turnsServicesOn: false,
  watchRefused: false, watchFails: false, sessions: [], stopTakesMs: 0, stoppingUntil: 0,
});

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

export const expoLocationNext = {
  BackgroundSessionState: { NOT_RUNNING: 'NOT_RUNNING', PENDING: 'PENDING', PROMOTED: 'PROMOTED' },
  LocationProfile: { DEFAULT: 'default', FITNESS: 'fitness' },
  LocationAccuracy: { FULL: 'full', REDUCED: 'reduced', NOT_GRANTED: 'notGranted' },
  LocationScope: { WHEN_IN_USE: 'whenInUse', NOT_GRANTED: 'notGranted' },
  Location: {
    requestForegroundPermissions: async () => ({ granted: phone.location !== 'notGranted', accuracy: phone.location }),
    getForegroundPermissions: async () => ({ granted: phone.location !== 'notGranted', accuracy: phone.location }),
    requestNotificationPermissions: async () => ({ granted: phone.notificationsAllowed }),
    getNotificationPermissions: async () => ({ granted: phone.notificationsAllowed }),
    hasLocationServicesEnabled: () => phone.servicesOn,
    enableLocationServices: async () => (phone.servicesOn ||= phone.turnsServicesOn),
    ensureBackgroundSessionStarted: async (o: Phone['sessions'][number]) => {
      if (isStopping()) throw new Error('the previous session is still stopping');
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

export const expoSqlite = { openDatabaseSync: () => phone.db };

const join = (parts: (string | { uri: string })[]) =>
  parts.map((p) => (typeof p === 'string' ? p : p.uri).replace(/\/$/, '')).join('/');

class File {
  uri: string;
  constructor(...parts: (string | { uri: string })[]) { this.uri = join(parts); }
  get name() { return this.uri.split('/').pop()!; }
  get exists() { return phone.files.has(this.uri); }
  get lastModified() { return phone.files.get(this.uri)?.lastModified ?? null; }
  get modificationTime() { return this.lastModified; }
  create() { this.writeSync(''); }
  writeSync(content: string) { phone.files.set(this.uri, { content, lastModified: Date.now() }); }
  async write(content: string) { this.writeSync(content); }
  delete() { if (!phone.files.delete(this.uri)) throw new Error('no such file'); }
}
class Directory {
  uri: string;
  constructor(...parts: (string | { uri: string })[]) { this.uri = join(parts); }
  get exists() { return true; }
  create() {}
  list() { return [...phone.files.keys()].filter((uri) => uri.startsWith(`${this.uri}/`)).map((uri) => new File(uri)); }
}
export const CACHE = 'file:///data/user/0/nl.draf.app/cache';
export const expoFileSystem = { File, Directory, Paths: { cache: new Directory(CACHE) } };

export const expoSharing = {
  isAvailableAsync: async () => true,
  shareAsync: jest.fn(async (_uri: string, _options?: object) => {}),
};
