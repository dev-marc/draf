import { useEffect, useRef, useState, type ReactNode } from 'react';
import { BackHandler, KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { BackupError, CLOUD_PASSWORD_NAME, normalizePassword, type RestoreResult } from '../core/backup';
import type { CloudStatus } from '../core/cloud/cloudBackup';
import { CloudError } from '../core/cloud/errors';
import { autofill } from '../platform/autofill';
import { inTurn } from '../platform/backupFiles';
import { cloud } from '../platform/cloud';
import { copyPassword, newPassword } from '../platform/password';
import { store } from '../platform/recorder';
import { NewPassword, PasswordCheck, Progress, Restored } from './BackupParts';
import { Button } from './Button';
import { Checkbox } from './Checkbox';
import { Dialog } from './Dialog';
import { formatDate } from './format';
import { NotInCloud } from './ImagesField';
import { Notice } from './Notice';
import { Card, Muted, Page } from './Page';
import { PasswordFields } from './PasswordFields';
import { PrivacyLink } from './PrivacyLink';
import { Body, Display, Label } from './Text';
import { colors, space } from './tokens';
import { useCloud } from './useCloud';

type RestoreFailure = 'notFound' | 'wasClosed' | 'offline' | 'unavailable' | 'tooNew' | 'noSpace';

type Step =
  | { name: 'home'; offFailed: boolean }
  | { name: 'risks'; next: 'setUp' | 'restore' }
  | { name: 'password' | 'check'; password: string; copied: boolean; failed: boolean }
  | { name: 'restore'; failure: RestoreFailure | null }
  | { name: 'busy'; done: number; total: number }
  | { name: 'restored'; result: RestoreResult };

const HOME: Step = { name: 'home', offFailed: false };

function failureOf(error: unknown): RestoreFailure {
  if (error instanceof BackupError) return error.code === 'tooNew' || error.code === 'noSpace' ? error.code : 'unavailable';
  if (!(error instanceof CloudError)) return 'unavailable';
  return error.code === 'missing' ? 'notFound' : error.code === 'closed' ? 'wasClosed' : error.code === 'offline' ? 'offline' : 'unavailable';
}

function Section({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Label accessibilityRole="header">{title}</Label>
      <Muted>{text}</Muted>
      {children}
    </View>
  );
}

function StatusCard({ status }: { status: CloudStatus }) {
  const { t, i18n } = useTranslation();
  const { lastAt, waiting, tooLarge, isBusy, problem } = status;
  const isComplete = waiting === 0 && tooLarge === 0;
  const text = () => {
    if (waiting > 0 && isBusy) return waiting === 1 ? t('cloud.uploadingOne') : t('cloud.uploading', { count: waiting });
    if (waiting > 0) return waiting === 1 ? t('cloud.againOne') : t('cloud.again', { count: waiting });
    return store.listFinished().length === 0 ? t('cloud.empty') : t('cloud.complete');
  };
  return (
    <View style={[styles.card, isComplete && styles.complete]}>
      <View>
        <Label style={styles.muted}>{t('cloud.last')}</Label>
        <Display size={28}>
          {lastAt === null ? t('cloud.never') : formatDate(lastAt, -new Date(lastAt).getTimezoneOffset(), i18n.language)}
        </Display>
      </View>
      {(waiting > 0 || isComplete) && <Body accessibilityLiveRegion="polite">{text()}</Body>}
      {waiting > 0 && !isBusy && problem === 'full' && <Body>{t('cloud.full')}</Body>}
      {waiting > 0 && !isBusy && problem === 'refused' && <Body>{t('cloud.refused')}</Body>}
      {tooLarge > 0 && <Body>{tooLarge === 1 ? t('cloud.tooLargeOne') : t('cloud.tooLarge', { count: tooLarge })}</Body>}
      {waiting > 0 && <Button title={t('cloud.tryNow')} disabled={isBusy} onPress={cloud.refresh} />}
      <NotInCloud />
    </View>
  );
}

type HomeProps = { status: CloudStatus; offFailed: boolean; turningOff: boolean; onSetUp: () => void; onRestore: () => void; onTurnOff: () => void };

function Home({ status, offFailed, turningOff, onSetUp, onRestore, onTurnOff }: HomeProps) {
  const { t } = useTranslation();
  const [asking, setAsking] = useState(false);
  const cancel = () => setAsking(false);

  if (status.state === 'off') {
    return (
      <>
        <View style={[styles.card, styles.complete]}>
          <Label accessibilityRole="header">{t('cloud.introTitle')}</Label>
          <Body>{t('cloud.intro')}</Body>
          <Muted>{t('cloud.introMore')}</Muted>
          <NotInCloud />
          <PrivacyLink />
        </View>
        <Button title={t('cloud.setUp')} kind="primary" large onPress={onSetUp} />
        <Section title={t('cloud.restoreTitle')} text={t('cloud.restoreText')}>
          <Button title={t('cloud.restore')} onPress={onRestore} />
        </Section>
      </>
    );
  }
  if (status.state === 'closed') {
    return (
      <>
        <Notice error texts={[t('cloud.closed')]} />
        <NotInCloud />
        <Button title={t('cloud.setUp')} kind="primary" large onPress={onSetUp} />
        <Section title={t('cloud.restoreTitle')} text={t('cloud.closedRestore')}>
          <Button title={t('cloud.restore')} onPress={onRestore} />
        </Section>
      </>
    );
  }
  return (
    <>
      {status.state === 'locked' ? (
        <>
          <Notice error texts={[t('cloud.locked')]} />
          <NotInCloud />
          <Button title={t('cloud.enter')} kind="primary" disabled={turningOff} onPress={onRestore} />
        </>
      ) : (
        <StatusCard status={status} />
      )}
      {offFailed && <Notice error texts={[t('cloud.offFailed')]} />}
      <Section title={t('cloud.passwordTitle')} text={t('cloud.renewText')}>
        <Button title={t('cloud.renew')} disabled={turningOff} onPress={onSetUp} />
      </Section>
      <Section title={t('cloud.offTitle')} text={t('cloud.offText')}>
        <Button title={t(turningOff ? 'cloud.offBusy' : 'cloud.turnOff')} disabled={turningOff} onPress={() => setAsking(true)} />
      </Section>
      <Dialog visible={asking} title={t('cloud.offAsk')} onCancel={cancel}>
        <Body>{t('cloud.offAskText')}</Body>
        <Button
          title={t('cloud.offConfirm')}
          kind="primary"
          onPress={() => {
            cancel();
            onTurnOff();
          }}
        />
        <Button title={t('cloud.cancel')} onPress={cancel} />
      </Dialog>
    </>
  );
}

const RISKS = ['hacking', 'loss', 'password'] as const;

/** Before a backup is turned on. The box is off each time this opens. */
function Risks({ onAccepted }: { onAccepted: () => void }) {
  const { t } = useTranslation();
  const [accepted, setAccepted] = useState(false);
  return (
    <>
      {RISKS.map((risk) => (
        <View key={risk} style={styles.risk}>
          <Label accessibilityRole="header">{t(`cloud.risks.${risk}Title`)}</Label>
          <Muted small>{t(`cloud.risks.${risk}`)}</Muted>
        </View>
      ))}
      <Checkbox title={t('cloud.accept')} checked={accepted} onChange={setAccepted} />
      <PrivacyLink />
      <Button title={t('password.continue')} kind="primary" large disabled={!accepted} onPress={onAccepted} />
    </>
  );
}

type RestoreProps = {
  failure: RestoreFailure | null; waiting: boolean; input: string; onChange: (input: string) => void; onSubmit: () => void;
};

function Restore({ failure, waiting, input, onChange, onSubmit }: RestoreProps) {
  const { t } = useTranslation();
  const submit = () => {
    if (input.trim()) onSubmit();
  };
  const text = failure && {
    notFound: t('cloud.notFound'),
    wasClosed: t('cloud.wasClosed'),
    offline: t('cloud.offline'),
    unavailable: t('cloud.unavailable'),
    tooNew: t('cloud.tooNew'),
    noSpace: t('restore.noSpace'),
  }[failure];
  return (
    <>
      <Body>{t('cloud.restoreAsk')}</Body>
      <PasswordFields label={t('cloud.restoreLabel')} value={input} waiting={waiting} onChange={onChange} onSubmit={submit} />
      {text && <Notice error texts={[text]} />}
      <Button
        title={t(waiting ? 'cloud.restoring' : 'cloud.start')} kind="primary" large disabled={waiting || !input.trim()} onPress={submit}
      />
    </>
  );
}

/** `onBack` returns to where the runner came from, `onClose` to the activities. */
type Props = { onBack: () => void; onClose: () => void; bottomInset: number };

export function CloudScreen({ onBack, onClose, bottomInset }: Props) {
  const { t } = useTranslation();
  const status = useCloud();
  const [step, setStep] = useState<Step>(HOME);
  /** Prevents a second tap, and leaving in the middle of it. */
  const [waiting, setWaiting] = useState(false);
  const isWaiting = useRef(false);
  /** What the runner typed. It stays when restoring fails. */
  const [input, setInput] = useState('');

  async function run(action: () => Promise<void>): Promise<void> {
    if (isWaiting.current) return;
    isWaiting.current = true;
    setWaiting(true);
    try {
      await action();
    } finally {
      isWaiting.current = false;
      setWaiting(false);
    }
  }

  function back(): void {
    if (isWaiting.current) return;
    if (step.name === 'check' || step.name === 'restore') autofill.cancel();
    setInput('');
    if (step.name === 'home') onBack();
    else if (step.name === 'check') setStep({ ...step, name: 'password', copied: false, failed: false });
    else setStep(HOME);
  }
  const latestBack = useRef(back);
  latestBack.current = back;
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      latestBack.current();
      return true;
    });
    return () => subscription.remove();
  }, []);

  const start = (next: 'setUp' | 'restore') => (next === 'setUp' ? showPassword() : setStep({ name: 'restore', failure: null }));
  const hasAccepted = useRef(false);
  /**
   * Turning on needs an answer, but a backup that is on already does not, also when this phone lost the password.
   * Another phone can turn it off while a page is open, so this is asked again at the end.
   */
  const needsAnswer = () => !hasAccepted.current && ['off', 'closed'].includes(cloud.status().state);
  function open(next: 'setUp' | 'restore'): void {
    hasAccepted.current = false;
    if (needsAnswer()) setStep({ name: 'risks', next });
    else start(next);
  }
  function accept(next: 'setUp' | 'restore'): void {
    hasAccepted.current = true;
    start(next);
  }

  const showPassword = () => setStep({ name: 'password', password: newPassword(), copied: false, failed: false });

  const copy = (password: string) => run(async () => {
    await copyPassword(password).catch(() => {});
    setStep({ name: 'password', password, copied: true, failed: false });
  });

  const leaveForm = () => {
    autofill.cancel();
    setStep(HOME);
  };

  const turnOn = (password: string) => run(async () => {
    // The page then says that the backup was turned off.
    if (needsAnswer()) return leaveForm();
    try {
      const { state } = cloud.status();
      await (state === 'on' || state === 'locked' ? cloud.renew(password) : cloud.setUp(password));
      autofill.commit();
      setStep(HOME);
    } catch {
      setStep({ name: 'check', password, copied: false, failed: true });
    }
  });

  const restore = () => run(async () => {
    if (needsAnswer()) return leaveForm();
    let isOpened = false;
    /** Only an opened backup shows that the password is right, so the fields stay until then. */
    const opened = () => {
      if (!isOpened) autofill.commit();
      isOpened = true;
    };
    setStep({ name: 'restore', failure: null });
    try {
      const result = await inTurn(() => cloud.restore(normalizePassword(input), (done, total) => {
        opened();
        setStep({ name: 'busy', done, total });
      }));
      opened();
      setInput('');
      setStep({ name: 'restored', result });
    } catch (error) {
      setStep({ name: 'restore', failure: failureOf(error) });
    }
  });

  const turnOff = () => run(async () => {
    setStep(HOME);
    try {
      await cloud.turnOff();
    } catch {
      setStep({ name: 'home', offFailed: true });
    }
  });

  function content(): [title: string, body: ReactNode] {
    switch (step.name) {
      case 'home': return [t('cloud.title'), (
        <Home
          status={status} offFailed={step.offFailed} turningOff={waiting}
          onSetUp={() => open('setUp')} onRestore={() => open('restore')} onTurnOff={() => void turnOff()}
        />
      )];
      case 'risks': return [t('cloud.risksTitle'), <Risks onAccepted={() => accept(step.next)} />];
      case 'password': return [t('cloud.passwordTitle'), (
        <NewPassword
          password={step.password} explanation={t('cloud.passwordText')} once={t('cloud.passwordOnce')} copied={step.copied}
          waiting={waiting} onCopy={() => void copy(step.password)} onSaved={() => setStep({ ...step, name: 'check' })}
        />
      )];
      case 'check': return [t('password.checkTitle'), (
        <PasswordCheck
          password={step.password} savedAs={CLOUD_PASSWORD_NAME} label={t('cloud.passwordTitle')} question={t('cloud.passwordCheck')} failed={step.failed}
          waiting={waiting} onChecked={() => void turnOn(step.password)}
        />
      )];
      case 'restore': return [t('cloud.restoreTitle'), (
        <Restore failure={step.failure} waiting={waiting} input={input} onChange={setInput} onSubmit={() => void restore()} />
      )];
      case 'busy': return [t('cloud.restoreTitle'), <Progress text={t('cloud.restoring')} done={step.done} total={step.total} />];
      case 'restored': return [t('cloud.restoreTitle'), (
        <Restored
          result={step.result} onClose={onClose}
          damaged={step.result.failed === 1 ? t('cloud.damagedOne') : t('cloud.damaged', { count: step.result.failed })}
        />
      )];
    }
  }
  const [title, body] = content();

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.screen}>
      <ScrollView
        key={step.name}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.content, { paddingBottom: space[8] + bottomInset }]}
      >
        <Page title={title}>
          {body}
        </Page>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: space[4], gap: space[6] },
  section: { gap: space[3] },
  risk: { gap: space[1] },
  muted: { color: colors.inkMuted },
  card: { gap: space[3], padding: space[4], backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  complete: { borderColor: colors.lime },
});
