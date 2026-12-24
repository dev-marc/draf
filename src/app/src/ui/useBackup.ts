import type { File } from 'expo-file-system';
import { useEffect, useRef, useState } from 'react';
import { BackHandler } from 'react-native';
import { useTranslation } from 'react-i18next';
import {
  BackupError, backupFileName, isLastGroup, normalizePassword, openBackup, restoreBackup, writeBackup,
  type BackupErrorCode, type RestoreResult,
} from '../core/backup';
import { cleanUpBackups, createZip, discardZip, pickBackup, saveToFolder, shareZip, type PickedBackup } from '../platform/backupFiles';
import { copyPassword, loadPassword, newPassword, savePassword } from '../platform/password';
import { store } from '../platform/recorder';
import { formatShort } from './format';

type Made = {
  zip: File;
  name: string;
  ids: string[];
  /** Another app may still be reading the zip, so it is left to the clean-up of shared files. */
  shared: boolean;
};

/** All backups use the same folder, and one can still be running when Android creates the screen again. */
let isRunning = false;

export type BackupStep =
  | { name: 'home'; hasPassword: boolean; failed: boolean }
  | { name: 'password'; password: string; copied: boolean }
  | { name: 'check'; password: string; failed: boolean }
  | { name: 'busy'; kind: 'make' | 'restore'; done: number; total: number }
  | { name: 'save'; made: Made; asking: boolean; failed: boolean }
  | { name: 'saved'; made: Made }
  | { name: 'unlock'; picked: PickedBackup; wrong: boolean }
  | { name: 'restored'; result: RestoreResult }
  | { name: 'refused'; code: BackupErrorCode };

/** The steps of making and restoring a backup. `onClose` returns to the start screen. */
export function useBackup(onClose: () => void) {
  const { t, i18n } = useTranslation();
  const [step, setStep] = useState<BackupStep>({ name: 'home', hasPassword: false, failed: false });
  /** True while waiting for Android, for example for the folder picker. Prevents a second tap. */
  const [waiting, setWaiting] = useState(true);
  const isWaiting = useRef(true);

  function run(action: () => Promise<void>): void {
    if (isWaiting.current || isRunning) return;
    isWaiting.current = true;
    isRunning = true;
    setWaiting(true);
    void action().finally(() => {
      isRunning = false;
      isWaiting.current = false;
      setWaiting(false);
    });
  }

  async function goHome(failed = false): Promise<void> {
    setStep({ name: 'home', hasPassword: (await loadPassword()) !== null, failed });
  }

  async function make(password: string): Promise<void> {
    const progress = (done: number, total: number) => setStep({ name: 'busy', kind: 'make', done, total });
    try {
      progress(0, store.listFinished().length);
      const now = Date.now();
      const name = backupFileName(now, -new Date(now).getTimezoneOffset());
      const { zip, result } = await createZip(name, password, (writer) =>
        writeBackup(store, writer, (r) =>
          t('gpx.name', { date: formatShort(r.startedAt, r.utcOffsetMin, i18n.language) }), progress));
      setStep({ name: 'save', made: { zip, name: zip.name, ids: result, shared: false }, asking: false, failed: false });
    } catch {
      await goHome(true);
    }
  }

  function confirm(made: Made): void {
    store.confirmBackup(made.ids, Date.now());
    setStep({ name: 'saved', made });
  }

  async function unlock(picked: PickedBackup, input: string | null): Promise<void> {
    try {
      const stored = await loadPassword();
      const password = input === null ? stored : normalizePassword(input);
      // Without a password, this still finds out whether the file is a backup at all.
      const opened = await openBackup(picked.zip, password || '-');
      if (!opened) return setStep({ name: 'unlock', picked, wrong: input !== null });
      // The phone keeps working without it: the next backup then makes a new one.
      if (stored === null) await savePassword(opened.password).catch(() => {});
      const result = await restoreBackup(store, opened, (done, total) =>
        setStep({ name: 'busy', kind: 'restore', done, total }));
      cleanUpBackups();
      setStep({ name: 'restored', result });
    } catch (error) {
      cleanUpBackups();
      setStep({ name: 'refused', code: error instanceof BackupError ? error.code : 'unreadable' });
    }
  }

  const actions = {
    make: () => run(async () => {
      const password = await loadPassword();
      if (password) await make(password);
      else actions.showNewPassword();
    }),
    showNewPassword: () => setStep({ name: 'password', password: newPassword(), copied: false }),
    copy: (password: string) => run(async () => {
      await copyPassword(password);
      setStep({ name: 'password', password, copied: true });
    }),
    askCheck: (password: string) => setStep({ name: 'check', password, failed: false }),
    check: (password: string, input: string) => run(async () => {
      if (!isLastGroup(password, input)) return;
      try {
        await savePassword(password);
      } catch {
        return setStep({ name: 'check', password, failed: true });
      }
      await make(password);
    }),
    saveToFolder: (made: Made) => run(async () => {
      try {
        const name = await saveToFolder(made.zip);
        if (name === null) return;
        confirm({ ...made, name });
        if (!made.shared) discardZip(made.zip);
      } catch {
        setStep({ name: 'save', made, asking: false, failed: true });
      }
    }),
    share: (made: Made) => run(async () => {
      try {
        await shareZip(made.zip, t('save.share'));
        setStep({ name: 'save', made: { ...made, shared: true }, asking: true, failed: false });
      } catch {
        setStep({ name: 'save', made, asking: false, failed: true });
      }
    }),
    answerShared: (made: Made, saved: boolean) => {
      try {
        if (saved) confirm(made);
        else setStep({ name: 'save', made, asking: false, failed: false });
      } catch {
        setStep({ name: 'save', made, asking: false, failed: true });
      }
    },
    restore: () => run(async () => {
      try {
        const picked = await pickBackup();
        if (picked) await unlock(picked, null);
      } catch (error) {
        setStep({ name: 'refused', code: error instanceof BackupError ? error.code : 'unreadable' });
      }
    }),
    unlock: (picked: PickedBackup, input: string) => run(() => unlock(picked, input)),
    home: () => run(goHome),
  };

  /** Also the back button of the phone. Nothing happens during a backup or restore. */
  function back(): void {
    if (isWaiting.current) return;
    if (step.name === 'home') return onClose();
    if (step.name === 'check') {
      return setStep({ name: 'password', password: step.password, copied: false });
    }
    if (step.name === 'save' && !step.made.shared) discardZip(step.made.zip);
    if (step.name === 'unlock') cleanUpBackups();
    actions.home();
  }

  const latestBack = useRef(back);
  latestBack.current = back;

  useEffect(() => {
    void goHome().finally(() => {
      isWaiting.current = false;
      setWaiting(false);
    });
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      latestBack.current();
      return true;
    });
    return () => subscription.remove();
  }, []);

  return { step, waiting, back, actions };
}
