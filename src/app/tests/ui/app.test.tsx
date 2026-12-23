import type * as Rntl from '@testing-library/react-native/pure';
import type * as ReactNative from 'react-native';
import nl from '../../src/locales/nl.json';
import type * as Native from '../support/native';
import type { Phone } from '../support/native';

jest.mock('expo-location/next', () => require('../support/native').expoLocationNext);
jest.mock('expo-sqlite', () => require('../support/native').expoSqlite);
jest.mock('expo-file-system', () => require('../support/native').expoFileSystem);
jest.mock('expo-sharing', () => require('../support/native').expoSharing);
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

/** 2026-12-23 18:35:01 at UTC+5:30: a zone that computers running this test are unlikely to be in. */
const T0 = Date.UTC(2026, 11, 23, 13, 5, 1);
const DOWNLOAD = /^GPX downloaden van /;

beforeEach(() => {
  jest.useFakeTimers({ now: T0 });
});

let close: (() => Promise<void>) | null = null;
afterEach(async () => {
  await close?.();
  close = null;
  jest.restoreAllMocks();
  jest.useRealTimers();
});

/** Starts the app as a new process on the given phone. */
async function launch(phone: Phone, { reducedMotion = false } = {}) {
  await close?.();
  const now = Date.now();
  jest.resetModules();
  const native: typeof Native = require('../support/native');
  native.usePhone(phone);
  const RN: typeof ReactNative = require('react-native');
  const rntl: typeof Rntl = require('@testing-library/react-native/pure');
  jest.setSystemTime(now); // importing the testing library restarts the fake clock
  jest.spyOn(Date.prototype, 'getTimezoneOffset').mockReturnValue(-330);
  const React: typeof import('react') = require('react');

  const stateListeners = new Set<(s: string) => void>();
  RN.AppState.currentState = 'active';
  jest.spyOn(RN.AppState, 'addEventListener').mockImplementation((type, listener) => {
    if (type === 'change') stateListeners.add(listener as (s: string) => void);
    return { remove: () => stateListeners.delete(listener as (s: string) => void) } as never;
  });
  jest.spyOn(RN.AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(reducedMotion);
  const vibrate = jest.spyOn(RN.Vibration, 'vibrate').mockImplementation(() => {});
  const openSettings = jest.spyOn(RN.Linking, 'openSettings').mockResolvedValue();

  const App = require('../../src/App').default;
  await rntl.render(React.createElement(App));
  const { screen, fireEvent, act } = rntl;
  const wait = (ms: number) => act(async () => { await jest.advanceTimersByTimeAsync(ms); });
  await wait(0);
  close = () => rntl.cleanup();

  const button = (name: string | RegExp) => screen.getByRole('button', { name });
  const area = { measure: (done: (...n: number[]) => void) => done(0, 0, 300, 80, 0, 0) };
  // The button under the finger; it disappears when the run stops while the finger is still down.
  let pressed: ReturnType<typeof button> | null = null;
  const touch = (pageX: number, pageY: number) => ({
    currentTarget: area, target: area, persist() {}, preventDefault() {}, stopPropagation() {},
    nativeEvent: { pageX, pageY, locationX: pageX, locationY: pageY, timestamp: Date.now(), touches: [], changedTouches: [] },
  });

  const app = {
    screen, wait, button, vibrate, openSettings, native, fireEvent,
    tap: async (name: string | RegExp) => {
      await fireEvent.press(button(name));
      await wait(0);
    },
    finger: {
      down: () => {
        pressed = button('Stop');
        return fireEvent(pressed, 'responderGrant', touch(150, 40));
      },
      move: (x: number, y: number) => fireEvent(pressed!, 'responderMove', touch(x, y)),
      up: async () => {
        if (screen.queryByRole('button', { name: 'Stop' })) await fireEvent(pressed!, 'responderRelease', touch(150, 40));
      },
    },
    appState: (state: 'active' | 'background') => act(async () => {
      RN.AppState.currentState = state;
      [...stateListeners].forEach((l) => l(state));
    }),
    position: (over: object) => act(async () => { native.sendPosition(Date.now(), 0, over); }),
    failGps: () => act(async () => { native.failGps(); }),
    run: async (seconds: number, metresPerSecond = 3) => {
      for (let i = 0; i < seconds; i++) {
        await wait(1000);
        await act(async () => { native.sendPosition(Date.now(), ((Date.now() - T0) / 1000) * metresPerSecond); });
      }
    },
    mode: () => screen.queryByRole('button', { name: 'Start' }) ? 'idle'
      : screen.queryByRole('button', { name: 'Pauze' }) ? 'recording'
        : screen.queryByRole('button', { name: 'Stop' }) ? 'paused' : 'unknown',
    hold: async () => {
      await app.finger.down();
      await wait(3000);
      await app.finger.up();
      await wait(0);
    },
  };
  return app;
}

const newPhone = (): Phone => jest.requireActual('../support/native').newPhone();

async function paused(options?: { reducedMotion?: boolean }) {
  const phone = newPhone();
  const app = await launch(phone, options);
  await app.tap('Start');
  await app.run(10);
  await app.tap('Pauze');
  expect(app.mode()).toBe('paused');
  return { app, phone };
}

async function finished() {
  const { app, phone } = await paused();
  await app.hold();
  expect(app.mode()).toBe('idle');
  return { app, phone };
}

describe('the three modes', () => {
  it('idle: Start and an empty list', async () => {
    const app = await launch(newPhone());
    expect(app.mode()).toBe('idle');
    app.screen.getByText('Activiteiten');
    app.screen.getByText('Nog geen activiteiten.');
    expect(app.screen.queryByText(nl.record.stopHint, { includeHiddenElements: true })).toBeNull();
  });

  it('recording: time, distance, GPS status and Pauze, but no Stop or Verder', async () => {
    const phone = newPhone();
    const app = await launch(phone);
    await app.tap('Start');
    expect(app.mode()).toBe('recording');
    app.screen.getByText('Zoeken naar GPS…');
    expect(phone.notification).toBe('Opname loopt');

    await app.run(20);
    app.screen.getByText('GPS goed');
    app.screen.getByLabelText('Tijd 0:20');
    app.screen.getByLabelText('Afstand 0,06 km');
    expect(app.screen.queryByRole('button', { name: 'Stop' })).toBeNull();
    expect(app.screen.queryByRole('button', { name: 'Verder' })).toBeNull();
    expect(app.native.activeWatchers().map((w) => w.interval)).toEqual([1]);
  });

  it('paused: Verder, Stop and the hint; time, distance and GPS stand still', async () => {
    const { app, phone } = await paused();
    app.screen.getByText('Gepauzeerd');
    app.button('Verder');
    // Visible text; screen readers get it as the hint of the button.
    app.screen.getByText('Houd 3 seconden vast om te stoppen', { includeHiddenElements: true });
    expect(app.button('Stop').props.accessibilityHint).toBe('Houd 3 seconden vast om te stoppen');
    expect(app.screen.queryByRole('button', { name: 'Pauze' })).toBeNull();
    expect(phone.notification).toBe('Gepauzeerd');
    expect(app.native.activeWatchers()).toEqual([]);
    await app.run(60);
    app.screen.getByLabelText('Tijd 0:10');
    app.screen.getByLabelText('Afstand 0,03 km');
  });

  it('Verder records again', async () => {
    const { app, phone } = await paused();
    await app.wait(50_000);
    await app.tap('Verder');
    expect(app.mode()).toBe('recording');
    expect(phone.notification).toBe('Opname loopt');
    await app.run(5);
    app.screen.getByLabelText('Tijd 0:15');
  });
});

it('buttons are large enough: 72 dp for the main ones, 48 dp for the others', async () => {
  const height = (b: { props: Record<string, unknown> }) =>
    (jest.requireActual<typeof ReactNative>('react-native').StyleSheet.flatten(b.props.style as object) as { minHeight?: number }).minHeight;
  const app = await launch(newPhone());
  expect(height(app.button('Start'))).toBeGreaterThanOrEqual(72);
  await app.tap('Start');
  await app.run(5);
  expect(height(app.button('Pauze'))).toBeGreaterThanOrEqual(72);
  await app.tap('Pauze');
  for (const name of ['Verder', 'Stop']) expect(height(app.button(name))).toBeGreaterThanOrEqual(72);
  await app.hold();
  expect(height(app.button(DOWNLOAD))).toBeGreaterThanOrEqual(48);
});

it('Stop takes exactly the place of Pauze, with the hint above it', async () => {
  const app = await launch(newPhone());
  await app.tap('Start');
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
  const pauze = place('Pauze');
  await app.tap('Pauze');
  const stop = place('Stop');
  expect(stop.size).toEqual(pauze.size);
  expect(stop.below).toEqual(pauze.below);

  const order = JSON.stringify(app.screen.toJSON());
  const hint = order.indexOf('"children":["Houd 3 seconden vast om te stoppen"]');
  expect(hint).toBeGreaterThan(-1);
  expect(hint).toBeLessThan(order.lastIndexOf('"children":["Stop"]'));
});

describe('hold to stop', () => {
  it('does not stop after 2,999 ms and stops at 3,000 ms while the finger is still down', async () => {
    const { app, phone } = await paused();
    app.vibrate.mockClear();
    await app.finger.down();
    expect(app.vibrate).toHaveBeenCalledTimes(1);
    await app.wait(2999);
    expect(app.mode()).toBe('paused');
    await app.wait(1);
    expect(app.mode()).toBe('idle');
    expect(app.vibrate).toHaveBeenCalledTimes(2);
    expect(phone.notification).toBeNull();
    app.button(DOWNLOAD);
  });

  it('starts over after an early release', async () => {
    const { app } = await paused();
    await app.finger.down();
    await app.wait(2900);
    await app.finger.up();
    await app.wait(5000);
    expect(app.mode()).toBe('paused');
    await app.finger.down();
    await app.wait(2900);
    expect(app.mode()).toBe('paused');
    await app.wait(100);
    expect(app.mode()).toBe('idle');
  });

  it('starts over when the finger slides off the button', async () => {
    const { app } = await paused();
    await app.finger.down();
    await app.wait(1500);
    await app.finger.move(150, 85); // just below the button
    await app.wait(5000);
    expect(app.mode()).toBe('paused');
    await app.finger.move(150, 40);
    await app.wait(2900);
    expect(app.mode()).toBe('paused');
  });

  it('starts over when the app goes to the background', async () => {
    const { app } = await paused();
    await app.finger.down();
    await app.wait(2000);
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
    expect(app.screen.queryByText('Activiteit stoppen?')).toBeNull();
  });

  it('counts down with reduced motion', async () => {
    const { app } = await paused({ reducedMotion: true });
    await app.finger.down();
    for (const count of ['3', '2', '1']) {
      app.screen.getByText(count);
      await app.wait(1000);
    }
    expect(app.mode()).toBe('idle');
  });
});

describe('stopping with TalkBack', () => {
  const activate = async (app: Awaited<ReturnType<typeof launch>>) => {
    await app.fireEvent(app.button('Stop'), 'accessibilityAction', { nativeEvent: { actionName: 'activate' } });
    await app.wait(0);
  };

  it('asks first: Annuleren keeps the run, Stoppen ends it', async () => {
    const { app } = await paused();
    expect(app.button('Stop').props.accessibilityActions).toEqual([expect.objectContaining({ name: 'activate' })]);
    await activate(app);
    app.screen.getByText('Activiteit stoppen?');
    await app.tap('Annuleren');
    expect(app.mode()).toBe('paused');
    expect(app.screen.queryByText('Activiteit stoppen?')).toBeNull();
    await activate(app);
    await app.tap('Stoppen');
    expect(app.mode()).toBe('idle');
    app.button(DOWNLOAD);
  });
});

describe('sharing', () => {
  it('shares a GPX file from cache/share with the GPX MIME type', async () => {
    const { app, phone } = await finished();
    app.screen.getByText('0,03 km');
    await app.tap(DOWNLOAD);

    const { shareAsync } = app.native.expoSharing;
    expect(shareAsync).toHaveBeenCalledTimes(1);
    const [uri, options] = shareAsync.mock.calls[0]!;
    expect(uri).toBe(`${app.native.CACHE}/share/draf-2026-12-23-183501.gpx`);
    expect(options).toMatchObject({ mimeType: 'application/gpx+xml', dialogTitle: expect.any(String) });
    const { content } = phone.files.get(uri)!;
    expect(content).toContain('<name>Activiteit 23-12-2026 18:35</name>');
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
    await app.tap(DOWNLOAD);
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
    await app.tap(DOWNLOAD);
    app.screen.getByText('Delen lukt niet. Probeer het opnieuw.');
    await app.tap(DOWNLOAD);
    expect(app.native.expoSharing.shareAsync).toHaveBeenCalledTimes(2);
    expect(app.screen.queryByText('Delen lukt niet. Probeer het opnieuw.')).toBeNull();
  });

  it.each([['no fixes', {}], ['only inaccurate fixes', { horizontalAccuracy: 80 }]])(
    'saves an activity with %s, but does not offer a download', async (_, over) => {
      const app = await launch(newPhone());
      await app.tap('Start');
      await app.wait(5000);
      if ('horizontalAccuracy' in over) await app.position(over);
      await app.tap('Pauze');
      await app.hold();
      const download = app.button('Geen GPS-punten');
      expect(download.props.accessibilityState).toMatchObject({ disabled: true });
      expect(app.screen.queryByRole('button', { name: DOWNLOAD })).toBeNull();
      await app.fireEvent.press(download);
      expect(app.native.expoSharing.shareAsync).not.toHaveBeenCalled();
      app.screen.getByText('0:05');
    });

  it('lists the newest activity first', async () => {
    const { app } = await finished();
    await app.wait(HOUR);
    await app.tap('Start');
    await app.run(20);
    await app.tap('Pauze');
    await app.hold();
    const labels = app.screen.getAllByRole('button', { name: DOWNLOAD }).map((b) => b.props.accessibilityLabel);
    expect(labels).toEqual([expect.stringContaining('19:35'), expect.stringContaining('18:35')]);
  });
});

type App = Awaited<ReturnType<typeof launch>>;
/** The error messages on the screen. */
const errors = (app: App) => (['saveFailed', 'startFailed'] as const)
  .filter((key) => app.screen.queryAllByText(nl.record[key]).length > 0);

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
    await app.tap('Start');
    expect(app.mode()).toBe('idle');
    app.screen.getByText(nl.permission.location);
    await app.tap('Instellingen openen');
    expect(app.openSettings).toHaveBeenCalled();
    expect(phone.notification).toBeNull();

    phone.location = 'full';
    await app.tap('Start');
    expect(app.mode()).toBe('recording');
    expect(app.screen.queryByText(nl.permission.location)).toBeNull();
  });

  it('records without notifications, with a warning', async () => {
    const app = await launch({ ...newPhone(), notificationsAllowed: false });
    await app.tap('Start');
    expect(app.mode()).toBe('recording');
    app.screen.getByText(nl.permission.notifications);
  });

  it('says so when GPS refuses, and leaves nothing behind', async () => {
    const phone = { ...newPhone(), watchRefused: true };
    const app = await launch(phone);
    await app.tap('Start');
    expect(app.mode()).toBe('idle');
    app.screen.getByText(nl.record.startFailed);
    expect(phone.notification).toBeNull();
    app.screen.getByText('Nog geen activiteiten.');
  });

  it('does not start while location services stay off, and says so', async () => {
    const phone: Phone = { ...newPhone(), servicesOn: false };
    const app = await launch(phone);
    await app.tap('Start');
    expect(app.mode()).toBe('idle');
    expect(errors(app)).toEqual(['startFailed']);
    expect(phone.sessions).toEqual([]);
    expect(app.native.unpausedWatchers()).toEqual([]);

    phone.servicesOn = true;
    await app.tap('Start');
    expect(app.mode()).toBe('recording');
    expect(errors(app)).toEqual([]);
  });

  it('starts when the user turns location services on', async () => {
    const app = await launch({ ...newPhone(), servicesOn: false, turnsServicesOn: true });
    await app.tap('Start');
    expect(app.mode()).toBe('recording');
    expect(errors(app)).toEqual([]);
  });

  it('stays paused after Verder while location services stay off, and says so', async () => {
    const { app, phone } = await paused();
    phone.servicesOn = false;
    await app.tap('Verder');
    expect(app.mode()).toBe('paused');
    expect(errors(app)).toEqual(['startFailed']);
    expect(phone.notification).toBe('Gepauzeerd');
    expect(app.native.unpausedWatchers()).toEqual([]);
  });

  it('starts a new run right after stopping, while the previous session is still stopping', async () => {
    const { app, phone } = await paused();
    phone.stopTakesMs = 1000;
    await app.hold();
    await app.tap('Start');
    await app.wait(2000);
    expect(app.mode()).toBe('recording');
    expect(errors(app)).toEqual([]);
  });

  it('warns while fixes cannot be saved, and stores them later', async () => {
    const phone = newPhone();
    const app = await launch(phone);
    await app.tap('Start');
    await app.run(2);
    const repair = blockInserts(phone, 'fixes');
    await app.run(3);
    app.screen.getByText(nl.record.saveFailed);
    repair();
    await app.run(1);
    expect(app.screen.queryByText(nl.record.saveFailed)).toBeNull();
    expect(phone.db.getAllSync('SELECT t FROM fixes', [])).toHaveLength(6);
  });
});

it('GPS status and distance work when the phone clock is an hour ahead', async () => {
  const app = await launch(newPhone());
  await app.tap('Start');
  for (let s = 1; s <= 20; s++) {
    await app.wait(1000);
    await app.position({ timestamp: Date.now() - 3_600_000, coordinates: { latitude: -45 + s * 0.00004, longitude: -30 } });
  }
  app.screen.getByText('GPS goed');
  app.screen.getByLabelText('Afstand 0,08 km');
  for (let s = 0; s < 11; s++) await app.wait(1000);
  app.screen.getByText('Zoeken naar GPS…');
});

it.each([['after a pause', false], ['after a recovery', true]])(
  'a refused Verder %s leaves the run paused with GPS off', async (_, recovered) => {
    const { phone, app: before } = await paused();
    const app = recovered ? await launch(phone) : before;
    phone.watchRefused = true;
    await app.tap('Verder');
    expect(app.mode()).toBe('paused');
    app.screen.getByText(nl.record.startFailed);
    expect(phone.notification).toBe('Gepauzeerd');

    phone.watchRefused = false;
    await app.appState('background');
    await app.appState('active');
    await app.wait(0);
    expect(app.native.unpausedWatchers()).toEqual([]);
    await app.tap('Verder');
    expect(app.mode()).toBe('recording');
    expect(phone.notification).toBe('Opname loopt');
    expect(app.native.activeWatchers()).toHaveLength(1);
  });

it('GPS that stopped with an error comes back when the app returns to the foreground', async () => {
  const phone = newPhone();
  const app = await launch(phone);
  await app.tap('Start');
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
  app.screen.getByText('GPS goed');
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
    expect(phone.notification).toBe('Gepauzeerd');
    expect(app.native.unpausedWatchers()).toEqual([]);
  };
  const expectResumes = async (app: App) => {
    await app.tap('Verder');
    expect(app.mode()).toBe('recording');
    expect(errors(app)).toEqual([]);
  };

  describe.each([['after a pause', afterPause], ['after a recovery', afterRecovery]])('Verder %s', (_, prepare) => {
    it('storage fails: only that saving fails', async () => {
      const { app, phone } = await prepare();
      const repair = blockInserts(phone, 'segments');
      await app.tap('Verder');
      expectPaused(app, phone);
      expect(errors(app)).toEqual(['saveFailed']);
      repair();
      await expectResumes(app);
    });

    it('GPS fails: only that recording fails', async () => {
      const { app, phone } = await prepare();
      phone.watchRefused = true;
      await app.tap('Verder');
      expectPaused(app, phone);
      expect(errors(app)).toEqual(['startFailed']);
      phone.watchRefused = false;
      await expectResumes(app);
    });
  });

  async function pausedWithUnsavedFixes() {
    const phone = newPhone();
    const app = await launch(phone);
    await app.tap('Start');
    await app.run(3);
    const repair = blockInserts(phone, 'fixes');
    await app.run(2);
    await app.tap('Pauze');
    expect(app.mode()).toBe('paused');
    expect(errors(app)).toEqual(['saveFailed']);
    return { app, phone, repair };
  }

  it('Verder with unsaved fixes: only that saving fails', async () => {
    const { app, phone, repair } = await pausedWithUnsavedFixes();
    await app.tap('Verder');
    expectPaused(app, phone);
    expect(errors(app)).toEqual(['saveFailed']);
    repair();
    await expectResumes(app);
    expect(phone.db.getAllSync('SELECT t FROM fixes', [])).toHaveLength(5);
  });

  it('Verder with unsaved fixes and GPS that refuses as well: both', async () => {
    const { app, phone, repair } = await pausedWithUnsavedFixes();
    phone.watchRefused = true;
    await app.tap('Verder');
    expectPaused(app, phone);
    expect(errors(app)).toEqual(['saveFailed', 'startFailed']);
    repair();
    phone.watchRefused = false;
    await expectResumes(app);
  });

  it('GPS refuses after an earlier storage failure that left no unsaved fixes: only that recording fails', async () => {
    const { app, phone } = await paused();
    const repair = blockInserts(phone, 'segments');
    await app.tap('Verder');
    expect(errors(app)).toEqual(['saveFailed']);
    repair();
    phone.watchRefused = true;
    await app.tap('Verder');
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
    await app.tap('Start');
    expect(app.mode()).toBe('idle');
    expect(app.native.unpausedWatchers()).toEqual([]);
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
    await app.tap('Start');
    expect(app.mode()).toBe('idle');
    expect(phone.notification).toBeNull();
    expect(errors(app)).toEqual(['startFailed']);
  });
});

describe('after the app was killed', () => {
  async function relaunched() {
    const phone = newPhone();
    const app = await launch(phone);
    await app.tap('Start');
    await app.run(30);
    await app.wait(600_000); // no fixes any more: the process is gone
    return { phone, app: await launch(phone) };
  }

  it('shows the run as paused, with the time of the interruption and a battery hint', async () => {
    const { app } = await relaunched();
    expect(app.mode()).toBe('paused');
    app.screen.getByText('Je opname is onderbroken om 18:35. Alles tot dat moment is bewaard.');
    app.screen.getByText(nl.record.batteryHint);
    app.screen.getByLabelText('Tijd 0:30');
    app.screen.getByLabelText('Afstand 0,09 km');
    expect(app.native.activeWatchers()).toEqual([]);
    await app.tap('Instellingen openen');
    expect(app.openSettings).toHaveBeenCalled();
  });

  it('continues in a new segment after Verder, and both end up in the GPX', async () => {
    const { app, phone } = await relaunched();
    await app.tap('Verder');
    expect(app.mode()).toBe('recording');
    expect(app.screen.queryByText(/onderbroken/)).toBeNull();
    await app.run(10);
    app.screen.getByLabelText('Tijd 0:40');
    await app.tap('Pauze');
    await app.hold();
    await app.tap(DOWNLOAD);
    const [content] = [...phone.files.values()].map((f) => f.content);
    expect(content!.match(/<trkseg>/g)).toHaveLength(2);
    expect(content!.match(/<trkpt /g)).toHaveLength(40);
  });

  it('ends a leftover session when no run was left', async () => {
    const phone = { ...newPhone(), notification: 'Opname loopt' };
    const app = await launch(phone);
    expect(app.mode()).toBe('idle');
    expect(phone.notification).toBeNull();
  });
});
