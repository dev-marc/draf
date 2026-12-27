import type { Analysis } from '../analysis/analyze';
import type { ShareCrypto, ShareServer, ShareStore } from '../ports';
import type { RunSummary } from '../types';
import type { ShareChoices } from './choices';
import { toSharedRun } from './payload';
import { trimRoute, type TrimExtra } from './trim';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
/** The same as the server. */
const LIFETIME = 7 * DAY;
/** The same limit as the server. */
const MAX_CONTENT = 5 * 1024 * 1024;
/** An upload that seemed to fail can still arrive. After this, a run that the server does not know will not come. */
const LATE_UPLOAD_MS = 10 * MINUTE;

type Ports = { store: ShareStore; server: ShareServer; crypto: ShareCrypto; now: () => number };

/** Shares runs and removes them again. Whatever goes wrong, no run stays online that the runner cannot see and remove. */
export function createSharer({ store, server, crypto, now }: Ports) {
  const listeners = new Set<() => void>();
  let changes = 0;
  const uploads = new Map<string, Promise<void>>();
  /** Runs of which the last try failed, for a runner who left the share screen. */
  const failures = new Set<string>();
  /** One at a time; the next one always runs, because something may have been retired in the meantime. */
  let cleaning: Promise<void> = Promise.resolve();

  function changed(): void {
    changes++;
    listeners.forEach((listener) => listener());
  }

  /** Chosen once for each run. Throws when it cannot be kept. */
  function extraFor(runId: string): TrimExtra {
    const known = store.trimExtra(runId);
    if (known) return known;
    const extra = { start: crypto.random(), finish: crypto.random() };
    store.saveTrimExtra(runId, extra);
    return extra;
  }

  async function upload(run: RunSummary, analysis: Analysis, trimM: number | null, choices: ShareChoices): Promise<void> {
    if (store.activeShare(run.id, now())) return;
    const { visible } = trimRoute(analysis.points, trimM, extraFor(run.id));
    const { key, content } = await crypto.encrypt(JSON.stringify(toSharedRun(run, analysis, visible, choices)));
    if (content.length > MAX_CONTENT) throw new Error('too_large');
    const share = { id: crypto.id(), runId: run.id, key, deleteCode: crypto.deleteCode(), createdAt: now() };
    // Before the upload: if the answer gets lost, the app still knows what to remove.
    store.addShare(share);
    try {
      await server.upload(share.id, share.deleteCode, content);
      // By the clock of the phone, which decides what is shown. With the time of the server, a clock that is wrong
      // would hide a link that is still online.
      store.activateShare(share.id, share.createdAt + LIFETIME);
    } catch (error) {
      store.retireShare(share.id);
      throw error;
    } finally {
      // Also when the activity was deleted during the upload.
      void cleanUp();
    }
  }

  async function removeRetired(): Promise<void> {
    for (const { id, deleteCode, createdAt } of store.retiredShares()) {
      const result = await server.remove(id, deleteCode);
      if (result === 'removed' || Math.abs(now() - createdAt) > LATE_UPLOAD_MS) store.forgetShare(id);
    }
  }

  /** Removes what must no longer be online. Contacts the server only if there is something. Never throws. */
  function cleanUp(): Promise<void> {
    cleaning = cleaning.then(removeRetired).catch(() => {
      // No connection: the next time the app is opened tries again.
    });
    return cleaning;
  }

  return {
    /** Once per process: an upload that was cut off is not visible to the runner, so it must go. */
    start(): void {
      try {
        store.retireUploads(now() - 30 * DAY);
      } catch {
        // Storage is full: the next start tries again.
      }
    },

    cleanUp,
    extraFor,

    /** When the app is opened: a link can have expired, and there may be a connection again. */
    refresh(): void {
      changed();
      void cleanUp();
    },

    /** Rejects when the run is not online. The runner can then simply try again. */
    share(run: RunSummary, analysis: Analysis, trimM: number | null, choices: ShareChoices): Promise<void> {
      const busy = uploads.get(run.id);
      if (busy) return busy;
      failures.delete(run.id);
      const task = upload(run, analysis, trimM, choices)
        .catch((error: unknown) => {
          failures.add(run.id);
          throw error;
        })
        .finally(() => {
          uploads.delete(run.id);
          changed();
        });
      uploads.set(run.id, task);
      changed();
      return task;
    },

    isSharing: (runId: string): boolean => uploads.has(runId),
    hasFailed: (runId: string): boolean => failures.has(runId),
    /** The runner has seen it. */
    forgetFailure: (runId: string): void => { failures.delete(runId); },

    /** Rejects when the link may still be online; it then stays in the app. */
    async remove(runId: string): Promise<void> {
      const share = store.activeShare(runId, now());
      if (share) {
        await server.remove(share.id, share.deleteCode);
        store.forgetShare(share.id);
      }
      changed();
    },

    /** For useSyncExternalStore. */
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    changes: () => changes,
  };
}

export type Sharer = ReturnType<typeof createSharer>;
