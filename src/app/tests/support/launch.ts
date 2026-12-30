import type * as Rntl from '@testing-library/react-native/pure';
import type * as ReactNative from 'react-native';
import type * as Native from './native';
import type { Phone } from './native';

/** 2026-12-23 18:35:01 at UTC+5:30: a zone that computers running this test are unlikely to be in. */
export const T0 = Date.UTC(2026, 11, 23, 13, 5, 1);

/** The activities in the list. */
export const ACTIVITY = / December 2026 \d\d:\d\d$/i;

let close: (() => Promise<void>) | null = null;
export async function closeApp() {
  await close?.();
  close = null;
}

/** Starts the app as a new process on the given phone. */
export async function launch(phone: Phone, { reducedMotion = false, fetch }: { reducedMotion?: boolean; fetch?: unknown } = {}) {
  await close?.();
  const now = Date.now();
  jest.resetModules();
  const native: typeof Native = require('./native');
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

  const { getConstants } = RN.I18nManager;
  jest.spyOn(RN.I18nManager, 'getConstants').mockReturnValue({ ...getConstants(), localeIdentifier: phone.language });

  const App = require('../../src/App').default;
  // Loading the app installs Expo's fetch, so this has to come after it.
  if (fetch) globalThis.fetch = fetch as never;
  await rntl.render(React.createElement(App));
  const { fireEvent, act } = rntl;
  let { screen } = rntl;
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
    get screen() { return screen; },
    /** Android destroys the screen and makes a new one, while the process stays alive. */
    recreate: async () => {
      await rntl.cleanup();
      await rntl.render(React.createElement(App));
      ({ screen } = rntl);
      await wait(0);
    },
    wait, button, vibrate, openSettings, native, fireEvent,
    /** Everything written in a part of the screen, from top to bottom. */
    textsIn: (part: ReturnType<typeof button>) => rntl.within(part).getAllByText(/./).map(({ props }) => [props.children].flat().join('')),
    tap: async (name: string | RegExp) => {
      await fireEvent.press(button(name));
      await wait(0);
    },
    /** Something in the menu of an activity. */
    fromMenu: async (name: string) => {
      await app.tap(/^(More|Meer)$/);
      await app.tap(name);
    },
    /** The button or gesture of Android. */
    back: () => app.report(() => RN.DeviceEventEmitter.emit('hardwareBackPress')),
    /** From the start screen until the run is recorded, if everything is allowed. */
    go: async () => {
      await app.tap('Go');
      if (app.mode() === 'ready') await app.tap('Start');
    },
    /** To the export page, through the settings. */
    openExport: async () => {
      await app.tap('Settings');
      await app.tap(/^Export, /);
    },
    /** Opens an activity from the list; 0 is the newest. */
    openActivity: async (index = 0) => {
      await fireEvent.press(screen.getAllByRole('button', { name: ACTIVITY })[index]!);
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
    /** Something that Android or the native map reports. */
    report: async (event: () => unknown) => {
      await act(async () => { event(); });
      await wait(0);
    },
    failGps: () => act(async () => { native.failGps(); }),
    run: async (seconds: number, metresPerSecond = 3) => {
      for (let i = 0; i < seconds; i++) {
        await wait(1000);
        await act(async () => { native.sendPosition(Date.now(), ((Date.now() - T0) / 1000) * metresPerSecond); });
      }
    },
    mode: () => screen.queryByRole('button', { name: 'Go' }) ? 'idle'
      : screen.queryByRole('button', { name: 'Start' }) ? 'ready'
      : screen.queryByRole('button', { name: 'Pause' }) ? 'recording'
        : screen.queryByRole('button', { name: 'Stop' }) ? 'paused'
          : screen.queryByRole('button', { name: /^(Edit activity|Activiteit bewerken)$/ }) ? 'activity' : 'unknown',
    hold: async () => {
      await app.finger.down();
      await wait(2000);
      await app.finger.up();
      await wait(0);
    },
    /** Stops, and goes from the page of the activity to the list. */
    finish: async () => {
      await app.hold();
      await app.back();
    },
  };
  return app;
}
