import { FIRST_TYPE } from '../activityType';
import { BackupError, parseRun, restoreBackup, serializeRun, type Progress, type RestoreResult } from '../backup';
import type { BackupStore, CloudBackup, CloudCrypto, CloudPasswords, CloudServer, CloudStore, RunStore } from '../ports';
import { CloudError, type CloudErrorCode } from './errors';
import { deriveKeys, fileNameOf, type CloudKeys } from './keys';

const DAY = 24 * 60 * 60 * 1000;
export const WEEK = 7 * DAY;
/** The same limit as the server. */
const MAX_CONTENT = 5 * 1024 * 1024;

export type CloudState =
  | 'off'
  | 'on'
  /** Turned off, or replaced by a new password, on another phone. */
  | 'closed'
  /** On, but the phone cannot read the password any more. */
  | 'locked';

export type CloudStatus = {
  state: CloudState;
  /** When the last run was uploaded, or the backup was restored. */
  lastAt: number | null;
  waiting: number;
  /** A run has been waiting for more than a week. */
  isStuck: boolean;
  /** Runs that can never be uploaded. */
  tooLarge: number;
  /** Why the last try did not finish. */
  problem: CloudErrorCode | null;
  isBusy: boolean;
};

type Ports = {
  store: CloudStore & RunStore & BackupStore;
  server: CloudServer;
  crypto: CloudCrypto;
  passwords: CloudPasswords;
  now: () => number;
  /** Nothing is uploaded during a recording. */
  isRecording: () => boolean;
};

const OFF: CloudStatus = { state: 'off', lastAt: null, waiting: 0, isStuck: false, tooLarge: 0, problem: null, isBusy: false };

const codeOf = (error: unknown): CloudErrorCode | null => (error instanceof CloudError ? error.code : null);

/** The encrypted cloud backup. Without a backup in the store it never contacts the server. */
export function createCloudBackup({ store, server, crypto, passwords, now, isRecording }: Ports) {
  const listeners = new Set<() => void>();
  let changes = 0;
  let problem: CloudErrorCode | null = null;
  let syncing = false;
  /** Jobs of the runner that wait for a sync. It then stops after the current run. */
  let jobs = 0;
  let queue: Promise<unknown> = Promise.resolve();
  let known: { id: string; keys: CloudKeys } | null = null;

  function changed(): void {
    changes++;
    listeners.forEach((listener) => listener());
  }

  /** One at a time, so that a run is never uploaded while its backup is being deleted. */
  function inTurn<T>(work: () => Promise<T>): Promise<T> {
    const mine = queue.then(work);
    queue = mine.catch(() => {});
    return mine;
  }

  function asJob<T>(work: () => Promise<T>): Promise<T> {
    jobs++;
    return inTurn(async () => {
      jobs--;
      return work();
    });
  }

  /** Throws when the phone cannot read the password. */
  async function keysOf(backup: CloudBackup): Promise<CloudKeys> {
    if (known?.id === backup.id) return known.keys;
    const password = await passwords.load(backup.id);
    if (password === null) throw new CloudError('locked');
    const keys = await deriveKeys(crypto.sha256, password);
    known = { id: backup.id, keys };
    return keys;
  }

  async function forget(backup: CloudBackup): Promise<void> {
    store.forgetCloudBackup(backup.id);
    if (known?.id === backup.id) known = null;
    await passwords.remove(backup.id);
  }

  /** Deletes it from the server. Rejects when the server did not confirm that. */
  async function erase(backup: CloudBackup): Promise<void> {
    try {
      await server.close(backup);
    } catch (error) {
      const code = codeOf(error);
      if (code !== 'missing' && code !== 'closed') throw error;
    }
    await forget(backup);
  }

  /** Makes it if the server does not have it: it is new, or it was not used for a year. Then everything goes up again. */
  async function open(backup: CloudBackup): Promise<void> {
    try {
      await server.open(backup);
    } catch (error) {
      if (codeOf(error) !== 'missing') throw error;
      await server.create(backup);
      store.clearCloudFiles(backup.id);
      store.noteWaiting(backup.id, now());
    }
    store.saveCloudContact(backup.id, now());
  }

  /** False when it must stop halfway. */
  async function transfer(backup: CloudBackup): Promise<boolean> {
    // Also when nothing is waiting, so that the runner hears in time that the password is lost.
    const keys = await keysOf(backup);
    for (;;) {
      if (jobs > 0 || isRecording()) return false;
      const file = store.nextCloudFile(backup.id);
      if (!file) return true;
      const name = await fileNameOf(crypto.sha256, keys, file.runId);
      if (file.task === 'replace') {
        // The server never changes a file.
        await server.remove(backup, name);
        store.noteReplaced(backup.id, file.runId);
        continue;
      }
      if (file.task === 'remove') {
        await server.remove(backup, name);
        store.forgetCloudFile(backup.id, file.runId);
      } else {
        const data = store.loadRun(file.runId);
        // Deleted just now.
        if (!data) continue;
        try {
          const content = await crypto.encrypt(serializeRun(data), keys.encryptionKey, name);
          if (content.length > MAX_CONTENT) throw new CloudError('tooLarge');
          if (isRecording()) return false;
          await server.add(backup, name, content);
          store.saveCloudFile(backup.id, file.runId, 'uploaded', now());
        } catch (error) {
          if (codeOf(error) !== 'tooLarge') throw error;
          store.saveCloudFile(backup.id, file.runId, 'tooLarge', null);
        }
      }
      changed();
    }
  }

  const needsContact = ({ contactAt }: CloudBackup): boolean =>
    // In the future means that the clock was changed.
    contactAt === null || now() - contactAt >= DAY || contactAt > now();

  async function update(backup: CloudBackup): Promise<boolean> {
    try {
      if (needsContact(backup)) await open(backup);
      return await transfer(backup);
    } catch (error) {
      // Deleted since the last contact.
      if (codeOf(error) !== 'missing') throw error;
      await open(backup);
      return transfer(backup);
    }
  }

  async function syncAll(): Promise<void> {
    // One that the server refuses to delete must not stop the uploads.
    let failure: unknown = null;
    for (const old of store.cloudBackups('retired')) await erase(old).catch((error: unknown) => { failure = error; });
    await syncTarget();
    if (failure) throw failure;
  }

  async function syncTarget(): Promise<void> {
    const [next] = store.cloudBackups('next');
    const [current] = store.cloudBackups('current');
    // With a new password on the way, the old backup only still loses the runs that the runner deletes.
    const target = next ?? current;
    if (!target || target.isClosed) return;
    store.noteWaiting(target.id, now());
    changed();
    try {
      if (next && current && !current.isClosed) await removeDeleted(current);
      if (!(await update(target)) || !next) return;
    } catch (error) {
      if (codeOf(error) !== 'closed') throw error;
      // The runner turned it off elsewhere, so this phone must not bring it back.
      if (next) store.promoteCloudBackup(next.id);
      store.closeCloudBackup(target.id);
      return;
    }
    // Everything is in the new backup, so the old one can go.
    store.promoteCloudBackup(next.id);
    changed();
    for (const old of store.cloudBackups('retired')) await erase(old);
  }

  async function removeDeleted(backup: CloudBackup): Promise<void> {
    const removals = store.cloudRemovals(backup.id);
    if (removals.length === 0) return;
    try {
      const keys = await keysOf(backup);
      for (const runId of removals) {
        await server.remove(backup, await fileNameOf(crypto.sha256, keys, runId));
        store.forgetCloudFile(backup.id, runId);
      }
    } catch (error) {
      // It is deleted completely in the end.
      if (!['closed', 'missing', 'locked'].includes(codeOf(error)!)) throw error;
    }
  }

  function hasWork(): boolean {
    try {
      return store.cloudBackups('retired').length > 0 || store.cloudBackups('next').length > 0
        || store.cloudBackups('current').some((backup) => !backup.isClosed);
    } catch {
      return false;
    }
  }

  /** Uploads what is waiting. Never throws. */
  function sync(): Promise<void> {
    if (!hasWork()) return Promise.resolve();
    return inTurn(async () => {
      if (isRecording() || jobs > 0 || !hasWork()) return;
      syncing = true;
      changed();
      try {
        await syncAll();
        problem = null;
      } catch (error) {
        // Nothing else than a CloudError means that the storage of the phone fails.
        if (!isRecording()) problem = codeOf(error) ?? 'refused';
      } finally {
        syncing = false;
        changed();
      }
    });
  }

  function status(): CloudStatus {
    const [current] = store.cloudBackups('current');
    const [next] = store.cloudBackups('next');
    if (!current) return OFF;
    const target = next ?? current;
    const { waiting, waitingSince, tooLarge } = store.cloudCounts(target.id);
    return {
      state: target.isClosed ? 'closed' : problem === 'locked' ? 'locked' : 'on',
      lastAt: Math.max(current.lastAt ?? 0, next?.lastAt ?? 0) || null,
      waiting, tooLarge, problem,
      isStuck: waiting > 0 && waitingSince !== null && now() - waitingSince > WEEK,
      isBusy: syncing,
    };
  }

  /** Before anything goes online. Throws when the password cannot be kept. */
  async function add(password: string, role: 'current' | 'next'): Promise<CloudBackup> {
    const keys = await deriveKeys(crypto.sha256, password);
    await passwords.save(keys.id, password);
    known = { id: keys.id, keys };
    return store.addCloudBackup({ id: keys.id, accessKey: keys.accessKey, role });
  }

  /** The backup as a file to restore from. */
  const reader = (backup: Pick<CloudBackup, 'id' | 'accessKey'>, keys: CloudKeys) => ({
    files: async () => [],
    freeSpace: () => Infinity,
    async read(name: string): Promise<string> {
      const content = await server.read(backup, name);
      try {
        if (content === null) throw new Error('no_file');
        const text = await crypto.decrypt(content, keys.encryptionKey, name);
        parseRun(text);
        return text;
      } catch (error) {
        throw error instanceof BackupError ? error : new BackupError('damaged');
      }
    },
  });

  return {
    /** When the app is opened, after a run and after something was deleted. Does nothing without a backup. */
    refresh(): void {
      changed();
      void sync();
    },
    sync,

    /** At the start of a recording. A run that was cut off is uploaded later. */
    pause: (): void => server.cancel(),

    /** Turns it on. The uploads go on in the background. */
    async setUp(password: string): Promise<void> {
      await asJob(async () => {
        // One that was turned off elsewhere makes room.
        for (const old of store.cloudBackups('current')) await forget(old);
        await add(password, 'current');
        problem = null;
      });
      this.refresh();
    },

    /** The old backup stays until all runs are in the new one. */
    async renew(password: string): Promise<void> {
      await asJob(async () => {
        await add(password, 'next');
        problem = null;
      });
      this.refresh();
    },

    /** Rejects when the server did not confirm that everything is deleted. The backup then stays on. */
    turnOff: (): Promise<void> =>
      asJob(async () => {
        try {
          for (const role of ['retired', 'next', 'current'] as const) {
            for (const backup of store.cloudBackups(role)) await erase(backup);
          }
          problem = null;
        } finally {
          changed();
        }
      }),

    /**
     * Adds the missing runs and continues with that backup. Rejects with a CloudError or BackupError; no run was added
     * then. `missing` means that the password is wrong.
     */
    async restore(password: string, onProgress: Progress): Promise<RestoreResult> {
      const result = await asJob(async () => {
        const keys = await deriveKeys(crypto.sha256, password);
        const current = store.cloudBackups('next')[0] ?? store.cloudBackups('current')[0];
        // Only for a password that the phone lost. Another backup would leave the first one behind.
        if (current && !current.isClosed && current.id !== keys.id) throw new CloudError('missing');
        const files = new Set(await server.open(keys));
        const present: string[] = [];
        for (const run of store.listFinished()) {
          const name = await fileNameOf(crypto.sha256, keys, run.id);
          if (files.delete(name)) present.push(run.id);
        }
        // Deleted on this phone, but the server does not know that yet.
        for (const runId of store.cloudRemovals(keys.id)) files.delete(await fileNameOf(crypto.sha256, keys, runId));
        const before = new Set(present);
        const gearInFile = new Map<string, number | undefined>();
        const result = await restoreBackup(
          // They are not in an export.
          {
            ...store,
            addRestored(data) {
              store.addRestored(data, false);
              gearInFile.set(data.run.id, data.run.gear?.changedAt);
            },
          },
          { zip: reader(keys, keys), password: null, entries: [...files], missing: 0 },
          onProgress,
        );
        // If this is cut off, the next try finds all runs present, and adds none twice.
        if (current?.id !== keys.id) {
          if (current) await forget(current);
          await add(password, 'current');
        } else {
          await passwords.save(keys.id, password);
          known = { id: keys.id, keys };
        }
        store.noteWaiting(keys.id, now());
        for (const run of store.listFinished()) {
          if (before.has(run.id) || files.has(await fileNameOf(crypto.sha256, keys, run.id))) {
            store.saveCloudFile(keys.id, run.id, 'uploaded', now());
            // The backup can have the run without the name, description, labels, gear or type that it has on this phone.
            const differs = before.has(run.id)
              ? run.name !== null || run.description !== null || run.labels.length > 0 || run.gear !== null || run.type !== FIRST_TYPE
              // The phone keeps the gear that it already had.
              : gearInFile.has(run.id) && gearInFile.get(run.id) !== run.gear?.changedAt;
            if (differs) {
              store.replaceCloudFile(keys.id, run.id, now());
            }
          }
        }
        store.saveCloudContact(keys.id, now());
        problem = null;
        return { ...result, present: result.present + present.length };
      });
      this.refresh();
      return result;
    },

    status,
    /** For useSyncExternalStore. */
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    changes: () => changes,
  };
}

export type CloudBackupControl = ReturnType<typeof createCloudBackup>;
