import {
  BackgroundSessionState,
  Location,
  LocationProfile,
  type Position,
  type PositionWatchHandle,
} from 'expo-location/next';
import type { LocationSource, Totals } from '../core/ports';
import type { Fix } from '../core/types';
import i18n from '../i18n';
import { formatDuration, formatKm } from '../ui/format';
import { untilActive } from './appState';

/** The native side only holds a weak reference, so the handle must stay reachable here. */
let watcher: PositionWatchHandle | null = null;
/** One immediate restart per failure; the next one waits for the foreground. */
let restarted = false;
/** Only then may show() touch the notification. */
let isRecording = false;
/** A change of the notification that Android did not finish yet. */
let showing: Promise<void> | null = null;

const toFix = (p: Position): Fix => ({
  t: Math.round(p.timestamp),
  lat: p.coordinates.latitude,
  lon: p.coordinates.longitude,
  alt: p.altitude,
  mslAlt: p.mslAltitude,
  acc: p.horizontalAccuracy,
});

/** Starts the foreground service, or changes its notification when it already runs. */
async function showSession(status: 'recording' | 'paused', { distanceM, elapsedMs }: Totals): Promise<void> {
  await Location.ensureBackgroundSessionStarted({
    notificationTitle: i18n.t('notification.totals', {
      distance: i18n.t('record.km', { value: formatKm(distanceM, i18n.language) }),
      time: formatDuration(elapsedMs),
    }),
    notificationBody: i18n.t(`notification.${status}`),
    stopOnTaskRemoved: false,
  });
}

/** After this, no earlier change can replace the notification or start the service again. */
async function endShowing(): Promise<void> {
  isRecording = false;
  await showing;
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

function watch(onFix: (fix: Fix) => void, onError: (code: string) => void): void {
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
}

export const locationSource: LocationSource = {
  async search(onFix, onError) {
    watch(onFix, onError);
  },

  async start(onFix, onError, totals) {
    await untilActive();
    await untilSessionSettled();
    await showSession('recording', totals);
    watch(onFix, onError);
    isRecording = true;
  },

  async pause(totals) {
    // The service stays on so that Android keeps the app alive; only GPS goes off.
    watcher?.pause();
    await endShowing();
    await showSession('paused', totals);
  },

  async resume(totals) {
    await untilActive();
    await showSession('recording', totals);
    if (watcher?.resume()) {
      isRecording = true;
      return;
    }
    watcher?.pause();
    await showSession('paused', totals);
    throw new Error('watch_refused');
  },

  show(totals) {
    if (!isRecording || showing) return;
    showing = showSession('recording', totals)
      .catch(() => {
        // The next change tries again.
      })
      .finally(() => {
        showing = null;
      });
  },

  async stop() {
    disposeWatcher();
    await endShowing();
    await Location.stopBackgroundSession();
  },

  reviveIfNeeded() {
    if (!watcher) return;
    const { isPaused, isSubscribed } = watcher.status();
    if (!isPaused && !isSubscribed) watcher.restart();
  },
};
