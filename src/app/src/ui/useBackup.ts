import type { File } from 'expo-file-system';
import { useEffect, useRef, useState } from 'react';
import { BackHandler } from 'react-native';
import { useTranslation } from 'react-i18next';
import {
  BackupError, backupFileName, exportPasswordName, normalizePassword, openBackup, restoreBackup, writeBackup,
  type BackupErrorCode, type RestoreResult,
} from '../core/backup';
import { autofill } from '../platform/autofill';
import { cleanUpBackups, createZip, discardZip, inTurn, pickBackup, releaseZip, shareZip, takeBackZip, type PickedBackup } from '../platform/backupFiles';
import { copyPassword, loadPassword, newPassword, savePassword } from '../platform/password';
import { cleanUpImages } from '../platform/images';
import { store } from '../platform/recorder';
import { useKeywords } from './keywords';

type Made = {
  zip: File;
  name: string;
  ids: string[];
  /** Another app may still be reading the zip, so it is left to the clean-up of shared files. */
  shared: boolean;
};

export type BackupStep =
  | { name: 'home'; hasPassword: boolean; failed: boolean }
  | { name: 'password'; password: string; savedAs: string; copied: boolean }
  | { name: 'check'; password: string; savedAs: string; failed: boolean }
  | { name: 'busy'; kind: 'make' | 'restore'; done: number; total: number }
  | { name: 'save'; made: Made; asking: boolean; failed: boolean }
  | { name: 'saved'; made: Made }
  | { name: 'unlock'; picked: PickedBackup; wrong: boolean }
  | { name: 'restored'; result: RestoreResult }
  | { name: 'refused'; code: BackupErrorCode };

type PasswordStep = Extract<BackupStep, { name: 'password' }>;
type CheckStep = Extract<BackupStep, { name: 'check' }>;

function storedProtection(): boolean {
  try {
    return store.protectsExport();
  } catch {
    return true;
  }
}

/** The steps of making and restoring an export. `onBack` leaves the page. */
export function useBackup(onBack: () => void) {
  const { t } = useTranslation();
  const keywordsOf = useKeywords();
  const [step, setStep] = useState<BackupStep>({ name: 'home', hasPassword: false, failed: false });
  /** Whether an export gets a password. */
  const [isProtected, setIsProtected] = useState(storedProtection);
  /** True while waiting for Android, for example for the file picker. Prevents a second tap. */
  const [waiting, setWaiting] = useState(true);
  const isWaiting = useRef(true);

  function run(action: () => Promise<void>): void {
    if (isWaiting.current) return;
    isWaiting.current = true;
    setWaiting(true);
    void action().finally(() => {
      isWaiting.current = false;
      setWaiting(false);
    });
  }

  async function goHome(failed = false): Promise<void> {
    setStep({ name: 'home', hasPassword: (await loadPassword()) !== null, failed });
  }

  function protect(on: boolean): void {
    setIsProtected(on);
    try {
      store.setProtectsExport(on);
    } catch {
      // Storage is full: the choice then lasts for this visit.
    }
  }

  /** Without a password when it is null. */
  async function make(password: string | null): Promise<void> {
    const progress = (done: number, total: number) => setStep({ name: 'busy', kind: 'make', done, total });
    try {
      progress(0, store.listFinished().length);
      const now = Date.now();
      const name = backupFileName(now, -new Date(now).getTimezoneOffset());
      const { zip, result } = await inTurn(() => createZip(password, (writer) =>
        writeBackup(store, writer, progress, keywordsOf)));
      setStep({ name: 'save', made: { zip, name, ids: result, shared: false }, asking: false, failed: false });
    } catch {
      await goHome(true);
    }
  }

  function confirm(made: Made): void {
    store.confirmBackup(made.ids, Date.now());
    setStep({ name: 'saved', made });
  }

  async function unlock(picked: PickedBackup, input: string | null): Promise<void> {
    let hasForm = input !== null;
    try {
      const stored = await loadPassword();
      const password = input === null ? stored : normalizePassword(input);
      // Without a password, this still finds out whether the file is a backup at all.
      const opened = await openBackup(picked.zip, password || '-');
      if (!opened) return setStep({ name: 'unlock', picked, wrong: input !== null });
      if (hasForm) autofill.commit();
      hasForm = false;
      // The phone keeps working without it: the next backup then makes a new one.
      if (stored === null && opened.password !== null) await savePassword(opened.password).catch(() => {});
      const result = await restoreBackup(store, opened, (done, total) =>
        setStep({ name: 'busy', kind: 'restore', done, total }), { ...store, readImage: picked.zip.readImage });
      cleanUpBackups();
      cleanUpImages(store);
      setStep({ name: 'restored', result });
    } catch (error) {
      if (hasForm) autofill.cancel();
      cleanUpBackups();
      cleanUpImages(store);
      setStep({ name: 'refused', code: error instanceof BackupError ? error.code : 'unreadable' });
    }
  }

  const actions = {
    protect,
    make: () => run(async () => {
      if (!isProtected) return make(null);
      const password = await loadPassword();
      if (password) await make(password);
      else actions.showNewPassword();
    }),
    showNewPassword: () => {
      const now = Date.now();
      const savedAs = exportPasswordName(now, -new Date(now).getTimezoneOffset());
      setStep({ name: 'password', password: newPassword(), savedAs, copied: false });
    },
    copy: (shown: PasswordStep) => run(async () => {
      await copyPassword(shown.password);
      setStep({ ...shown, copied: true });
    }),
    askCheck: ({ password, savedAs }: PasswordStep) => setStep({ name: 'check', password, savedAs, failed: false }),
    /** The runner entered the right password. */
    check: (checked: CheckStep) => run(async () => {
      try {
        await savePassword(checked.password);
      } catch {
        return setStep({ ...checked, failed: true });
      }
      autofill.commit();
      // Someone who makes a new password wants to use it.
      if (!isProtected) protect(true);
      await make(checked.password);
    }),
    share: (made: Made) => run(async () => {
      let released: File | null = null;
      try {
        // After an earlier share the zip is already in the share folder.
        if (!made.shared) released = await releaseZip(made.zip, made.name);
        const zip = released ?? made.zip;
        await shareZip(zip, t('save.share'));
        setStep({ name: 'save', made: { ...made, zip, name: zip.name, shared: true }, asking: true, failed: false });
      } catch {
        try {
          const zip = released ? await takeBackZip(released) : made.zip;
          setStep({ name: 'save', made: { ...made, zip }, asking: false, failed: true });
        } catch {
          await goHome(true);
        }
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
        if (picked) await inTurn(() => unlock(picked, null));
      } catch (error) {
        setStep({ name: 'refused', code: error instanceof BackupError ? error.code : 'unreadable' });
      }
    }),
    unlock: (picked: PickedBackup, input: string) => run(() => inTurn(() => unlock(picked, input))),
    home: () => run(goHome),
  };

  /** Also the back button of the phone. Nothing happens during a backup or restore. */
  function back(): void {
    if (isWaiting.current) return;
    if (step.name === 'home') return onBack();
    if (step.name === 'check' || step.name === 'unlock') autofill.cancel();
    if (step.name === 'check') {
      return setStep({ name: 'password', password: step.password, savedAs: step.savedAs, copied: false });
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
    return () => {
      subscription.remove();
      // An export that was not shared may be readable. Waits for work that is still running.
      void inTurn(async () => cleanUpBackups());
    };
  }, []);

  return { step, waiting, isProtected, back, actions };
}
