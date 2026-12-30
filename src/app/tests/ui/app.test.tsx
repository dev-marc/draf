import type * as ReactNative from 'react-native';
import en from '../../src/locales/en.json';
import { ACTIVITY, closeApp, launch, T0 } from '../support/launch';
import type * as Native from '../support/native';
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

const DOWNLOAD = 'Download GPX';

beforeEach(() => {
  jest.useFakeTimers({ now: T0 });
});

afterEach(async () => {
  await closeApp();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

const newPhone = (): Phone => jest.requireActual('../support/native').newPhone();

async function paused(options?: { reducedMotion?: boolean }) {
  const phone = newPhone();
  const app = await launch(phone, options);
  await app.go();
  await app.run(10);
  await app.tap('Pause');
  expect(app.mode()).toBe('paused');
  return { app, phone };
}

async function finished() {
  const { app, phone } = await paused();
  await app.finish();
  expect(app.mode()).toBe('idle');
  return { app, phone };
}

describe('the three modes', () => {
  it('idle: Start and an empty list', async () => {
    const app = await launch(newPhone());
    expect(app.mode()).toBe('idle');
    app.screen.getByText('Activities');
    app.screen.getByText('No activities yet.');
    expect(app.screen.queryByText(en.record.stopHint, { includeHiddenElements: true })).toBeNull();
  });

  it('recording: time, distance, GPS status and Pause, but no Stop or Resume', async () => {
    const phone = newPhone();
    const app = await launch(phone);
    await app.go();
    expect(app.mode()).toBe('recording');
    app.screen.getByText('Searching for GPS…');
    expect(phone.notification).toBe('Recording');

    await app.run(20);
    app.screen.getByText('GPS good');
    app.screen.getByLabelText('Time 0:20');
    app.screen.getByLabelText('Distance 0.06 km');
    expect(app.screen.queryByRole('button', { name: 'Stop' })).toBeNull();
    expect(app.screen.queryByRole('button', { name: 'Resume' })).toBeNull();
    expect(app.native.activeWatchers().map((w) => w.interval)).toEqual([1]);
  });

  it('paused: Resume, Stop and the hint; time, distance and GPS stand still', async () => {
    const { app, phone } = await paused();
    app.screen.getByText('Paused');
    app.button('Resume');
    // Visible text; screen readers get it as the hint of the button.
    app.screen.getByText('Hold for 2 seconds to stop', { includeHiddenElements: true });
    expect(app.button('Stop').props.accessibilityHint).toBe('Hold for 2 seconds to stop');
    expect(app.screen.queryByRole('button', { name: 'Pause' })).toBeNull();
    expect(phone.notification).toBe('Paused');
    expect(app.native.activeWatchers()).toEqual([]);
    await app.run(60);
    app.screen.getByLabelText('Time 0:10');
    app.screen.getByLabelText('Distance 0.03 km');
  });

  it('Resume records again', async () => {
    const { app, phone } = await paused();
    await app.wait(50_000);
    await app.tap('Resume');
    expect(app.mode()).toBe('recording');
    expect(phone.notification).toBe('Recording');
    await app.run(5);
    app.screen.getByLabelText('Time 0:15');
  });
});

it('buttons are large enough: 72 dp for the main ones, 48 dp for the others', async () => {
  const height = (b: { props: Record<string, unknown> }) =>
    (jest.requireActual<typeof ReactNative>('react-native').StyleSheet.flatten(b.props.style as object) as { minHeight?: number }).minHeight;
  const app = await launch(newPhone());
  // In the top bar: as tall as the logo, but they react to a touch around them too.
  for (const name of ['Go', 'Statistics', 'Settings']) {
    expect(height(app.button(name))! + 2 * (app.button(name).props.hitSlop as number)).toBeGreaterThanOrEqual(48);
  }
  await app.go();
  await app.run(5);
  expect(height(app.button('Pause'))).toBeGreaterThanOrEqual(72);
  await app.tap('Pause');
  for (const name of ['Resume', 'Stop']) expect(height(app.button(name))).toBeGreaterThanOrEqual(72);
  await app.finish();
  expect(height(app.button(ACTIVITY))).toBeGreaterThanOrEqual(48);
  await app.openActivity();
  for (const name of ['Edit activity', 'Share as an image', 'More']) {
    expect(height(app.button(name))! + 2 * (app.button(name).props.hitSlop as number)).toBeGreaterThanOrEqual(48);
  }
  for (const item of [app.button('Show once'), app.screen.getByRole('link', { name: 'Map settings' })]) expect(height(item)).toBeGreaterThanOrEqual(48);
  await app.tap('More');
  for (const name of [DOWNLOAD, 'Delete activity']) expect(height(app.button(name))).toBeGreaterThanOrEqual(48);
});

it('Stop takes exactly the place of Pause, with the hint above it', async () => {
  const app = await launch(newPhone());
  await app.go();
  type Instance = ReturnType<typeof app.button>;
  const style = (i: Instance) => (jest.requireActual<typeof ReactNative>('react-native').StyleSheet
    .flatten(i.props.style as object) ?? {}) as Record<string, unknown>;
  /** Everything between the button and the bottom of the screen; it must be the last item at each level. */
  const place = (name: string) => {
    const button = app.button(name);
    const { minHeight, height, paddingVertical, padding, borderWidth } = style(button);
    const below: unknown[] = [];
    for (let i: Instance = button; i.parent; i = i.parent) {
      expect(i.parent.children.at(-1)).toBe(i);
      const s = style(i.parent);
      below.push(...['padding', 'paddingVertical', 'paddingBottom', 'marginBottom', 'justifyContent']
        .filter((key) => s[key] !== undefined && s[key] !== 0).map((key) => [key, s[key]]));
    }
    return { size: { minHeight, height, borderWidth }, below, paddings: { paddingVertical, padding } };
  };
  const pause = place('Pause');
  await app.tap('Pause');
  const stop = place('Stop');
  expect(stop.size).toEqual(pause.size);
  expect(stop.below).toEqual(pause.below);

  const order = JSON.stringify(app.screen.toJSON());
  const hint = order.indexOf('"children":["Hold for 2 seconds to stop"]');
  expect(hint).toBeGreaterThan(-1);
  expect(hint).toBeLessThan(order.lastIndexOf('"children":["Stop"]'));
});

describe('hold to stop', () => {
  it('does not stop after 1,999 ms and stops at 2,000 ms while the finger is still down', async () => {
    const { app, phone } = await paused();
    app.vibrate.mockClear();
    await app.finger.down();
    expect(app.vibrate).toHaveBeenCalledTimes(1);
    await app.wait(1999);
    expect(app.mode()).toBe('paused');
    await app.wait(1);
    expect(app.mode()).toBe('activity');
    expect(app.vibrate).toHaveBeenCalledTimes(2);
    expect(phone.notification).toBeNull();
  });

  it('starts over after an early release', async () => {
    const { app } = await paused();
    await app.finger.down();
    await app.wait(1900);
    await app.finger.up();
    await app.wait(5000);
    expect(app.mode()).toBe('paused');
    await app.finger.down();
    await app.wait(1900);
    expect(app.mode()).toBe('paused');
    await app.wait(100);
    expect(app.mode()).toBe('activity');
  });

  it('starts over when the finger slides off the button', async () => {
    const { app } = await paused();
    await app.finger.down();
    await app.wait(1500);
    await app.finger.move(150, 85); // just below the button
    await app.wait(5000);
    expect(app.mode()).toBe('paused');
    await app.finger.move(150, 40);
    await app.wait(1900);
    expect(app.mode()).toBe('paused');
  });

  it('starts over when the app goes to the background', async () => {
    const { app } = await paused();
    await app.finger.down();
    await app.wait(1500);
    await app.appState('background');
    await app.wait(5000);
    await app.appState('active');
    await app.wait(5000);
    expect(app.mode()).toBe('paused');
  });

  it('a short tap neither stops nor opens the dialog', async () => {
    const { app } = await paused();
    await app.finger.down();
    await app.wait(80);
    await app.finger.up();
    await app.wait(10_000);
    expect(app.mode()).toBe('paused');
    expect(app.screen.queryByText('Stop activity?')).toBeNull();
  });

  it('counts down with reduced motion', async () => {
    const { app } = await paused({ reducedMotion: true });
    await app.finger.down();
    for (const count of ['2', '1']) {
      app.screen.getByText(count);
      await app.wait(1000);
    }
    expect(app.mode()).toBe('activity');
  });
});

describe('after stopping', () => {
  it('shows the page of that activity, and then the list', async () => {
    const { app } = await finished();
    await app.wait(3_600_000);
    await app.go();
    await app.run(20);
    await app.tap('Pause');
    await app.hold();
    expect(app.mode()).toBe('activity');
    app.screen.getByLabelText('Start: 19:35');
    app.screen.getByLabelText('Total time 0:20');
    await app.back();
    expect([app.mode(), app.screen.getAllByRole('button', { name: ACTIVITY }).length]).toEqual(['idle', 2]);
    // Only once: the next visit to the list stays there.
    await app.tap('Statistics');
    await app.back();
    expect(app.mode()).toBe('idle');
  });

  it('stays on the recording when it cannot be saved, and shows the page once that works', async () => {
    const { app, phone } = await paused();
    phone.db.execSync("CREATE TRIGGER full BEFORE UPDATE ON runs BEGIN SELECT RAISE(ABORT, 'full'); END");
    await app.hold();
    expect(app.mode()).toBe('paused');
    app.screen.getByText(en.record.saveFailed);
    phone.db.execSync('DROP TRIGGER full');
    await app.hold();
    expect(app.mode()).toBe('activity');
  });
});

describe('stopping with TalkBack', () => {
  const activate = async (app: Awaited<ReturnType<typeof launch>>) => {
    await app.fireEvent(app.button('Stop'), 'accessibilityAction', { nativeEvent: { actionName: 'activate' } });
    await app.wait(0);
  };

  it('asks first: Cancel keeps the run, Stop activity ends it', async () => {
    const { app } = await paused();
    expect(app.button('Stop').props.accessibilityActions).toEqual([expect.objectContaining({ name: 'activate' })]);
    await activate(app);
    app.screen.getByText('Stop activity?');
    await app.tap('Cancel');
    expect(app.mode()).toBe('paused');
    expect(app.screen.queryByText('Stop activity?')).toBeNull();
    await activate(app);
    await app.tap('Stop activity');
    expect(app.mode()).toBe('activity');
  });
});

describe('sharing', () => {
  it('shares a GPX file from cache/share with the GPX MIME type', async () => {
    const { app, phone } = await finished();
    app.screen.getByText('0.03 km');
    await app.openActivity();
    await app.fromMenu(DOWNLOAD);

    const { shareAsync } = app.native.expoSharing;
    expect(shareAsync).toHaveBeenCalledTimes(1);
    const [uri, options] = shareAsync.mock.calls[0]!;
    expect(uri).toBe(`${app.native.CACHE}/share/draf-2026-12-23-183501.gpx`);
    expect(options).toMatchObject({ mimeType: 'application/gpx+xml', dialogTitle: expect.any(String) });
    const { content } = phone.files.get(uri)!;
    expect(content).toMatch(/<name>(Sunset|Evening|Twilight|Unwind) Run<\/name>/);
    expect(content.match(/<trkpt /g)).toHaveLength(10);
    expect(content).toContain('<ele>12.0</ele>');
  });

  const old = (app: { native: typeof Native }, phone: Phone, name: string, ageMs: number, folder = 'share') => {
    const uri = `${app.native.CACHE}/${folder}/${name}`;
    phone.files.set(uri, { content: '', lastModified: Date.now() - ageMs });
    return uri;
  };
  const HOUR = 3_600_000;

  it('before sharing, deletes files older than an hour and nothing else; keeps the shared file', async () => {
    const { app, phone } = await finished();
    const gone = old(app, phone, 'old.gpx', HOUR + 1000);
    const kept = [old(app, phone, 'recent.gpx', HOUR - 1000), old(app, phone, 'other', 9 * HOUR, 'images')];
    await app.openActivity();
    await app.fromMenu(DOWNLOAD);
    await app.wait(10_000);
    expect([...phone.files.keys()].sort()).toEqual(
      [...kept, `${app.native.CACHE}/share/draf-2026-12-23-183501.gpx`].sort());
    expect(phone.files.has(gone)).toBe(false);
  });

  it('also cleans up at launch', async () => {
    const phone = newPhone();
    const native: typeof Native = jest.requireActual('../support/native');
    old({ native }, phone, 'old.gpx', HOUR + 1000);
    const kept = old({ native }, phone, 'recent.gpx', HOUR - 1000);
    await launch(phone);
    expect([...phone.files.keys()]).toEqual([kept]);
  });

  it('says so when sharing fails, and can try again', async () => {
    const { app } = await finished();
    app.native.expoSharing.shareAsync.mockRejectedValueOnce(new Error('no app'));
    await app.openActivity();
    await app.fromMenu(DOWNLOAD);
    app.screen.getByText('Sharing does not work. Try again.');
    await app.fromMenu(DOWNLOAD);
    expect(app.native.expoSharing.shareAsync).toHaveBeenCalledTimes(2);
    expect(app.screen.queryByText('Sharing does not work. Try again.')).toBeNull();
  });

  it.each([['no fixes', {}], ['only inaccurate fixes', { horizontalAccuracy: 80 }]])(
    'saves an activity with %s, but does not offer a download', async (_, over) => {
      const app = await launch(newPhone());
      await app.go();
      await app.wait(5000);
      if ('horizontalAccuracy' in over) await app.position(over);
      await app.tap('Pause');
      await app.hold();
      app.screen.getByText(en.activity.noPointsText);
      expect(app.screen.queryByText('Route')).toBeNull();
      await app.fromMenu(DOWNLOAD);
      expect(app.button(DOWNLOAD).props.accessibilityState).toMatchObject({ disabled: true });
      expect(app.native.expoSharing.shareAsync).not.toHaveBeenCalled();
      app.screen.getByText('0:05');
    });

  it('lists the newest activity first', async () => {
    const { app } = await finished();
    await app.wait(HOUR);
    await app.go();
    await app.run(20);
    await app.tap('Pause');
    await app.finish();
    const labels = app.screen.getAllByRole('button', { name: ACTIVITY }).map((b) => b.props.accessibilityLabel);
    expect(labels).toEqual([expect.stringContaining('19:35'), expect.stringContaining('18:35')]);
  });
});

type App = Awaited<ReturnType<typeof launch>>;
/** The error messages on the screen. */
const errors = (app: App) => (['saveFailed', 'startFailed'] as const)
  .filter((key) => app.screen.queryAllByText(en.record[key]).length > 0);

/** Makes writing to a table fail, as with a full disk. Returns how to repair it. */
function blockInserts(phone: Phone, table: 'runs' | 'segments' | 'fixes') {
  phone.db.execSync(
    `CREATE TRIGGER full_${table} BEFORE INSERT ON ${table} BEGIN SELECT RAISE(ABORT, 'disk full'); END`);
  return () => phone.db.execSync(`DROP TRIGGER full_${table}`);
}

describe('permissions and errors', () => {
  it.each(['reduced', 'notGranted'] as const)('does not start with location access "%s", and explains', async (location) => {
    const phone: Phone = { ...newPhone(), location };
    const app = await launch(phone);
    await app.go();
    expect(app.mode()).toBe('idle');
    app.screen.getByText(en.permission.location);
    await app.tap('Open settings');
    expect(app.openSettings).toHaveBeenCalled();
    expect(phone.notification).toBeNull();

    phone.location = 'full';
    await app.go();
    expect(app.mode()).toBe('recording');
    expect(app.screen.queryByText(en.permission.location)).toBeNull();
  });

  it('records without notifications, with a warning', async () => {
    const app = await launch({ ...newPhone(), notificationsAllowed: false });
    await app.go();
    expect(app.mode()).toBe('recording');
    app.screen.getByText(en.permission.notifications);
  });

  it('says so when GPS refuses, and leaves nothing behind', async () => {
    const phone = { ...newPhone(), watchRefused: true };
    const app = await launch(phone);
    await app.go();
    expect(app.mode()).toBe('ready');
    app.screen.getByText(en.record.startFailed);
    expect(phone.notification).toBeNull();
    await app.back();
    expect(app.screen.queryByText(en.record.startFailed)).toBeNull();
    app.screen.getByText('No activities yet.');
  });

  it('does not start while location services stay off, and says so', async () => {
    const phone: Phone = { ...newPhone(), servicesOn: false };
    const app = await launch(phone);
    await app.go();
    expect(app.mode()).toBe('idle');
    expect(errors(app)).toEqual(['startFailed']);
    expect(phone.sessions).toEqual([]);
    expect(app.native.unpausedWatchers()).toEqual([]);

    phone.servicesOn = true;
    await app.go();
    expect(app.mode()).toBe('recording');
    expect(errors(app)).toEqual([]);
  });

  it('starts when the user turns location services on', async () => {
    const app = await launch({ ...newPhone(), servicesOn: false, turnsServicesOn: true });
    await app.go();
    expect(app.mode()).toBe('recording');
    expect(errors(app)).toEqual([]);
  });

  it('stays paused after Resume while location services stay off, and says so', async () => {
    const { app, phone } = await paused();
    phone.servicesOn = false;
    await app.tap('Resume');
    expect(app.mode()).toBe('paused');
    expect(errors(app)).toEqual(['startFailed']);
    expect(phone.notification).toBe('Paused');
    expect(app.native.unpausedWatchers()).toEqual([]);
  });

  it('starts a new run right after stopping, while the previous session is still stopping', async () => {
    const { app, phone } = await paused();
    phone.stopTakesMs = 1000;
    await app.finish();
    await app.go();
    await app.wait(2000);
    expect(app.mode()).toBe('recording');
    expect(errors(app)).toEqual([]);
  });

  it('warns while fixes cannot be saved, and stores them later', async () => {
    const phone = newPhone();
    const app = await launch(phone);
    await app.go();
    await app.run(2);
    const repair = blockInserts(phone, 'fixes');
    await app.run(3);
    app.screen.getByText(en.record.saveFailed);
    repair();
    await app.run(1);
    expect(app.screen.queryByText(en.record.saveFailed)).toBeNull();
    expect(phone.db.getAllSync('SELECT t FROM fixes', [])).toHaveLength(6);
  });
});

it('GPS status and distance work when the phone clock is an hour ahead', async () => {
  const app = await launch(newPhone());
  await app.go();
  for (let s = 1; s <= 20; s++) {
    await app.wait(1000);
    await app.position({ timestamp: Date.now() - 3_600_000, coordinates: { latitude: -45 + s * 0.00004, longitude: -30 } });
  }
  app.screen.getByText('GPS good');
  app.screen.getByLabelText('Distance 0.08 km');
  for (let s = 0; s < 11; s++) await app.wait(1000);
  app.screen.getByText('Searching for GPS…');
});

it.each([['after a pause', false], ['after a recovery', true]])(
  'a refused Resume %s leaves the run paused with GPS off', async (_, recovered) => {
    const { phone, app: before } = await paused();
    const app = recovered ? await launch(phone) : before;
    phone.watchRefused = true;
    await app.tap('Resume');
    expect(app.mode()).toBe('paused');
    app.screen.getByText(en.record.startFailed);
    expect(phone.notification).toBe('Paused');

    phone.watchRefused = false;
    await app.appState('background');
    await app.appState('active');
    await app.wait(0);
    expect(app.native.unpausedWatchers()).toEqual([]);
    await app.tap('Resume');
    expect(app.mode()).toBe('recording');
    expect(phone.notification).toBe('Recording');
    expect(app.native.activeWatchers()).toHaveLength(1);
  });

it('GPS that stopped with an error comes back when the app returns to the foreground', async () => {
  const phone = newPhone();
  const app = await launch(phone);
  await app.go();
  await app.run(5);
  phone.watchFails = true;
  await app.failGps();
  await app.wait(1000);
  phone.watchFails = false;
  await app.wait(60_000);
  expect(app.native.activeWatchers()).toEqual([]); // the one immediate restart failed as well

  await app.appState('background');
  await app.wait(1000);
  expect(app.native.activeWatchers()).toEqual([]);
  await app.appState('active');
  expect(app.native.activeWatchers()).toHaveLength(1);
  await app.run(5);
  expect(app.mode()).toBe('recording');
  app.screen.getByText('GPS good');
  expect(phone.db.getAllSync('SELECT segment, count(*) AS n FROM fixes GROUP BY segment', [])).toEqual([{ segment: 0, n: 10 }]);
});

describe('which error is shown', () => {
  const afterPause = () => paused();
  const afterRecovery = async () => {
    const { phone } = await paused();
    return { phone, app: await launch(phone) };
  };
  const expectPaused = (app: App, phone: Phone) => {
    expect(app.mode()).toBe('paused');
    expect(phone.notification).toBe('Paused');
    expect(app.native.unpausedWatchers()).toEqual([]);
  };
  const expectResumes = async (app: App) => {
    await app.tap('Resume');
    expect(app.mode()).toBe('recording');
    expect(errors(app)).toEqual([]);
  };

  describe.each([['after a pause', afterPause], ['after a recovery', afterRecovery]])('Resume %s', (_, prepare) => {
    it('storage fails: only that saving fails', async () => {
      const { app, phone } = await prepare();
      const repair = blockInserts(phone, 'segments');
      await app.tap('Resume');
      expectPaused(app, phone);
      expect(errors(app)).toEqual(['saveFailed']);
      repair();
      await expectResumes(app);
    });

    it('GPS fails: only that recording fails', async () => {
      const { app, phone } = await prepare();
      phone.watchRefused = true;
      await app.tap('Resume');
      expectPaused(app, phone);
      expect(errors(app)).toEqual(['startFailed']);
      phone.watchRefused = false;
      await expectResumes(app);
    });
  });

  async function pausedWithUnsavedFixes() {
    const phone = newPhone();
    const app = await launch(phone);
    await app.go();
    await app.run(3);
    const repair = blockInserts(phone, 'fixes');
    await app.run(2);
    await app.tap('Pause');
    expect(app.mode()).toBe('paused');
    expect(errors(app)).toEqual(['saveFailed']);
    return { app, phone, repair };
  }

  it('Resume with unsaved fixes: only that saving fails', async () => {
    const { app, phone, repair } = await pausedWithUnsavedFixes();
    await app.tap('Resume');
    expectPaused(app, phone);
    expect(errors(app)).toEqual(['saveFailed']);
    repair();
    await expectResumes(app);
    expect(phone.db.getAllSync('SELECT t FROM fixes', [])).toHaveLength(5);
  });

  it('Resume with unsaved fixes and GPS that refuses as well: both', async () => {
    const { app, phone, repair } = await pausedWithUnsavedFixes();
    phone.watchRefused = true;
    await app.tap('Resume');
    expectPaused(app, phone);
    expect(errors(app)).toEqual(['saveFailed', 'startFailed']);
    repair();
    phone.watchRefused = false;
    await expectResumes(app);
  });

  it('GPS refuses after an earlier storage failure that left no unsaved fixes: only that recording fails', async () => {
    const { app, phone } = await paused();
    const repair = blockInserts(phone, 'segments');
    await app.tap('Resume');
    expect(errors(app)).toEqual(['saveFailed']);
    repair();
    phone.watchRefused = true;
    await app.tap('Resume');
    expect(errors(app)).toEqual(['startFailed']);
  });

  it('Start when the unfinished run cannot be read: only that saving fails', async () => {
    const { phone } = await paused();
    const read = phone.db.getAllSync;
    phone.db.getAllSync = (sql, params) => {
      if (sql.includes("status <> 'finished'")) throw new Error('disk I/O error');
      return read(sql, params);
    };
    const app = await launch(phone);
    await app.go();
    expect(app.mode()).toBe('ready');
    expect(app.native.unpausedWatchers()).toHaveLength(1); // still searching
    expect(errors(app)).toEqual(['saveFailed']);
    phone.db.getAllSync = read;
    await app.tap('Start');
    expect(app.mode()).toBe('paused'); // the unfinished run comes back instead of a new one
    expect(errors(app)).toEqual([]);
  });

  it('Start when the run cannot be created: only that recording fails', async () => {
    const phone = newPhone();
    const app = await launch(phone);
    blockInserts(phone, 'runs');
    await app.go();
    expect(app.mode()).toBe('ready');
    expect(phone.notification).toBeNull();
    expect(errors(app)).toEqual(['startFailed']);
  });
});

describe('after the app was killed', () => {
  async function relaunched() {
    const phone = newPhone();
    const app = await launch(phone);
    await app.go();
    await app.run(30);
    await app.wait(600_000); // no fixes any more: the process is gone
    return { phone, app: await launch(phone) };
  }

  it('shows the run as paused, with the time of the interruption and a battery hint', async () => {
    const { app } = await relaunched();
    expect(app.mode()).toBe('paused');
    app.screen.getByText('Your recording was interrupted at 18:35. Everything up to that moment is saved.');
    app.screen.getByText(en.record.batteryHint);
    app.screen.getByLabelText('Time 0:30');
    app.screen.getByLabelText('Distance 0.09 km');
    expect(app.native.activeWatchers()).toEqual([]);
    await app.tap('Open settings');
    expect(app.openSettings).toHaveBeenCalled();
  });

  it('continues in a new segment after Resume, and both end up in the GPX', async () => {
    const { app, phone } = await relaunched();
    await app.tap('Resume');
    expect(app.mode()).toBe('recording');
    expect(app.screen.queryByText(/interrupted/)).toBeNull();
    await app.run(10);
    app.screen.getByLabelText('Time 0:40');
    await app.tap('Pause');
    await app.hold();
    await app.fromMenu(DOWNLOAD);
    const [content] = [...phone.files.values()].map((f) => f.content);
    expect(content!.match(/<trkseg>/g)).toHaveLength(2);
    expect(content!.match(/<trkpt /g)).toHaveLength(40);
  });

  it('ends a leftover session when no run was left', async () => {
    const phone = { ...newPhone(), notification: 'Recording' };
    const app = await launch(phone);
    expect(app.mode()).toBe('idle');
    expect(phone.notification).toBeNull();
  });
});
