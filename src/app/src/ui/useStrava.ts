import { useEffect, useRef, useState } from 'react';
import { BackHandler } from 'react-native';
import { useTranslation } from 'react-i18next';
import { readActivities } from '../core/strava/activities';
import { StravaError, type StravaErrorCode } from '../core/strava/errors';
import { importActivities, type ImportResult } from '../core/strava/importActivities';
import { choose, compare, EVERYTHING, spaceFor, type Choices, type Chosen, type Found } from '../core/strava/plan';
import { cleanUpBackups, inTurn } from '../platform/backupFiles';
import { cleanUpImages } from '../platform/images';
import { newId, store } from '../platform/recorder';
import { asStravaError, pause, pickStrava, type StravaZip } from '../platform/stravaFiles';
import { labelFrom } from './labels';

/** Kept free besides what the import needs, for the journal of the database. */
const MARGIN = 100 * 1024 * 1024;

const TAGS = { race: 'race', recovery: 'recovery', commute: 'commute', long_run: 'long', workout: 'workout', with_pet: 'pet', for_a_cause: 'cause' } as const;
const isKnownTag = (tag: string): tag is keyof typeof TAGS => Object.hasOwn(TAGS, tag);

export type StravaStep =
  | { name: 'intro' }
  | { name: 'opening'; cancelling: boolean }
  | { name: 'preview'; zip: StravaZip; found: Found; off: Choices; confirming: boolean }
  | { name: 'busy'; done: number; total: number; cancelling: boolean }
  | { name: 'done'; result: ImportResult; skipped: number }
  | { name: 'refused'; code: Exclude<StravaErrorCode, 'cancelled'> };

type Preview = Extract<StravaStep, { name: 'preview' }>;

const zone = { utcOffsetMin: (at: number) => -new Date(at).getTimezoneOffset(), name: Intl.DateTimeFormat().resolvedOptions().timeZone };

/** In bytes. */
export const neededFor = (chosen: readonly Chosen[], zip: StravaZip): number => spaceFor(chosen, zip.sizeOf) + MARGIN;

/** The steps of importing from Strava. `onBack` leaves the page. */
export function useStrava(onBack: () => void) {
  const { t } = useTranslation();
  const [step, setStep] = useState<StravaStep>({ name: 'intro' });
  /** While Android or the import is busy. Prevents a second tap. */
  const isWaiting = useRef(false);
  const isCancelled = useRef(false);
  const isGone = useRef(false);

  function run(action: () => Promise<void>): void {
    if (isWaiting.current) return;
    isWaiting.current = true;
    void action().finally(() => { isWaiting.current = false; });
  }

  function refuse(error: unknown): void {
    const { code } = asStravaError(error);
    setStep(code === 'cancelled' || isCancelled.current ? { name: 'intro' } : { name: 'refused', code });
  }

  function labelOf(tag: string, labels: readonly string[]): string | null {
    const text = !isKnownTag(tag) ? tag.replaceAll('_', ' ')
      : tag === 'race' || tag === 'recovery' ? t(`labels.standard.${tag}`) : t(`strava.tags.${TAGS[tag]}`);
    return labelFrom(text, labels);
  }

  async function pick(): Promise<void> {
    try {
      isCancelled.current = false;
      const zip = await pickStrava(() => setStep({ name: 'opening', cancelling: false }));
      if (!zip) return;
      if (isCancelled.current) throw new StravaError('cancelled');
      await inTurn(async () => {
        const labels = store.listLabels().map(({ label }) => label);
        const found = compare(readActivities(zip.table), {
          runs: store.listFinished(), gear: store.listGear(), labels, labelOf: (tag) => labelOf(tag, labels), newId, now: Date.now(),
        });
        setStep({ name: 'preview', zip, found, off: EVERYTHING, confirming: false });
      });
    } catch (error) {
      cleanUpBackups();
      refuse(error);
    }
  }

  async function start({ zip, found, off }: Preview): Promise<void> {
    const chosen = choose(found, off);
    isCancelled.current = false;
    setStep({ name: 'busy', done: 0, total: chosen.length, cancelling: false });
    try {
      const result = await importActivities(store, chosen, zip, zone, {
        onProgress: (done, total) => setStep({ name: 'busy', done, total, cancelling: isCancelled.current }),
        isCancelled: () => isCancelled.current,
        pause,
      });
      setStep({ name: 'done', result: { ...result, failed: result.failed + found.unreadable }, skipped: found.before + found.same });
    } catch (error) {
      // Only the storage can fail outside a file.
      refuse(error instanceof StravaError ? error : new StravaError('noSpace'));
    } finally {
      cleanUpBackups();
      // Photos of an import that stopped. On another page, there can be new ones that are not saved yet: then the next start does this.
      if (!isGone.current) cleanUpImages(store);
    }
  }

  const actions = {
    pick: () => run(pick),
    choose: (shown: Preview, off: Choices) => setStep({ ...shown, off }),
    ask: (shown: Preview, confirming: boolean) => setStep({ ...shown, confirming }),
    start: (shown: Preview) => run(() => inTurn(() => start(shown))),
    cancel: () => {
      isCancelled.current = true;
      setStep((shown) => (shown.name === 'busy' || shown.name === 'opening' ? { ...shown, cancelling: true } : shown));
    },
  };

  /** Also the back button of the phone. Nothing happens during the import, which has its own button. */
  function back(): void {
    if (step.name === 'opening') return actions.cancel();
    if (isWaiting.current) return;
    if (step.name === 'intro') return onBack();
    if (step.name === 'preview' || step.name === 'refused') cleanUpBackups();
    setStep({ name: 'intro' });
  }

  const latestBack = useRef(back);
  latestBack.current = back;

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      latestBack.current();
      return true;
    });
    return () => {
      subscription.remove();
      // Nobody would see that it goes on.
      isCancelled.current = true;
      isGone.current = true;
      // Waits for an import that is still running.
      void inTurn(async () => cleanUpBackups());
    };
  }, []);

  return { step, back, actions };
}
