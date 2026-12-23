import {
  BackgroundSessionState,
  Location,
  LocationProfile,
  type Position,
  type PositionWatchHandle,
} from 'expo-location/next';
import type { LocationSource } from '../core/ports';
import type { Fix } from '../core/types';
import i18n from '../i18n';
import { untilActive } from './appState';

/** The native side only holds a weak reference, so the handle must stay reachable here. */
let watcher: PositionWatchHandle | null = null;
/** One immediate restart per failure; the next one waits for the foreground. */
let restarted = false;

const toFix = (p: Position): Fix => ({
  t: Math.round(p.timestamp),
  lat: p.coordinates.latitude,
  lon: p.coordinates.longitude,
  alt: p.altitude,
  mslAlt: p.mslAltitude,
  acc: p.horizontalAccuracy,
});

/** Starts the foreground service, or changes its notification when it already runs. */
function showSession(status: 'recording' | 'paused'): Promise<void> {
  return Location.ensureBackgroundSessionStarted({
    notificationTitle: i18n.t('app.name'),
    notificationBody: i18n.t(`notification.${status}`),
    stopOnTaskRemoved: false,
  });
}

/** Starting is refused while the previous session is still stopping. */
async function untilSessionSettled(): Promise<void> {
  for (let tries = 0; tries < 40; tries++) {
    if (Location.getBackgroundSessionStatus().state !== BackgroundSessionState.PENDING) return;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}

function disposeWatcher(): void {
  watcher?.dispose();
  watcher = null;
}

export const locationSource: LocationSource = {
  async start(onFix, onError) {
    await untilActive();
    await untilSessionSettled();
    await showSession('recording');
    disposeWatcher();
    restarted = false;
    watcher = Location.watchPosition({
      profile: LocationProfile.FITNESS,
      onPosition: (position) => {
        restarted = false;
        onFix(toFix(position));
      },
      onError: ({ code }) => {
        if (!restarted) {
          restarted = true;
          watcher?.restart();
        }
        onError(code);
      },
    });
    // The profile alone gives one fix per 2 s.
    if (!watcher.withInterval(1).restart()) throw new Error('watch_refused');
  },

  async pause() {
    // The service stays on so that Android keeps the app alive; only GPS goes off.
    watcher?.pause();
    await showSession('paused');
  },

  async resume() {
    await untilActive();
    await showSession('recording');
    if (watcher?.resume()) return;
    watcher?.pause();
    await showSession('paused');
    throw new Error('watch_refused');
  },

  async stop() {
    disposeWatcher();
    await Location.stopBackgroundSession();
  },

  reviveIfNeeded() {
    if (!watcher) return;
    const { isPaused, isSubscribed } = watcher.status();
    if (!isPaused && !isSubscribed) watcher.restart();
  },
};
