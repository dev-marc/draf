import { useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { isLastGroup } from '../core/backup';
import { store } from '../platform/recorder';
import { Button, ButtonRow } from './Button';
import { Dialog } from './Dialog';
import { formatDate } from './format';
import { Notice } from './Notice';
import { Card, Muted, Page } from './Page';
import { PasswordInput } from './PasswordInput';
import { Switch } from './Switch';
import { Body, Display, Label } from './Text';
import { colors, space } from './tokens';
import { useBackup, type BackupStep } from './useBackup';

type Backup = ReturnType<typeof useBackup>;
type StepProps<N extends BackupStep['name']> = {
  step: Extract<BackupStep, { name: N }>;
  waiting: boolean;
  actions: Backup['actions'];
};

type HomeProps = { hasPassword: boolean; failed: boolean; isProtected: boolean; waiting: boolean; actions: Backup['actions'] };

function Home({ hasPassword, failed, isProtected, waiting, actions }: HomeProps) {
  const { t, i18n } = useTranslation();
  const [renewing, setRenewing] = useState(false);
  const { lastBackupAt, missing } = store.backupState();
  const isEmpty = store.listFinished().length === 0;
  const last = lastBackupAt === null
    ? t('backup.never')
    : formatDate(lastBackupAt, -new Date(lastBackupAt).getTimezoneOffset(), i18n.language);
  const status = () => {
    if (isEmpty) return t('backup.empty');
    if (missing === 0) return t('backup.complete');
    if (lastBackupAt === null) {
      return missing === 1 ? t('backup.onlyHereOne') : t('backup.onlyHere', { count: missing });
    }
    return missing === 1 ? t('backup.missingOne') : t('backup.missing', { count: missing });
  };
  return (
    <>
      <Card>
        <View>
          <Label style={styles.muted}>{t('backup.last')}</Label>
          <Display size={28}>{last}</Display>
        </View>
        <Body>{status()}</Body>
      </Card>
      <View style={styles.hint}>
        <Label accessibilityRole="header">{t('backup.whyTitle')}</Label>
        <Body>{t('backup.why')}</Body>
      </View>
      {failed && <Notice error texts={[t('backup.makeFailed')]} />}
      <View style={styles.section}>
        <Switch strong title={t('backup.protect')} on={isProtected} onChange={actions.protect} disabled={waiting} />
        {isProtected ? (
          <Muted>{t('backup.protected')}</Muted>
        ) : (
          <Body style={styles.warning} accessibilityLiveRegion="polite">{t('backup.unprotected')}</Body>
        )}
      </View>
      <Button title={t('backup.make')} kind="primary" large disabled={waiting || isEmpty} onPress={actions.make} />
      <View style={styles.section}>
        <Label accessibilityRole="header">{t('restore.title')}</Label>
        <Muted>{t('restore.hint')}</Muted>
        <Button title={t('restore.choose')} disabled={waiting} onPress={actions.restore} />
      </View>
      {hasPassword && !isEmpty && (
        <View style={styles.section}>
          <Label accessibilityRole="header">{t('password.section')}</Label>
          <Muted>{t('password.lost')}</Muted>
          <Button title={t('password.renew')} disabled={waiting} onPress={() => setRenewing(true)} />
        </View>
      )}
      <Dialog visible={renewing} title={t('password.renewTitle')} onCancel={() => setRenewing(false)}>
        <Body>{t('password.renewText')}</Body>
        <Button title={t('password.renew')} kind="primary" onPress={actions.showNewPassword} />
        <Button title={t('password.cancel')} onPress={() => setRenewing(false)} />
      </Dialog>
    </>
  );
}

function Password({ step: { password, copied }, waiting, actions }: StepProps<'password'>) {
  const { t } = useTranslation();
  return (
    <>
      <Body>{t('password.explain')}</Body>
      <View style={styles.password}>
        <Label style={styles.passwordText} maxFontSizeMultiplier={1.3} accessibilityLabel={[...password].join(' ')}>
          {password.replace(/((?:\w{5}-){2})/g, '$1\n')}
        </Label>
      </View>
      <Button title={copied ? t('password.copied') : t('password.copy')} disabled={waiting} onPress={() => actions.copy(password)} />
      <Notice error texts={[t('password.once')]} />
      <Button title={t('password.saved')} kind="primary" onPress={() => actions.askCheck(password)} />
    </>
  );
}

function Check({ step: { password, failed }, waiting, actions }: StepProps<'check'>) {
  const { t } = useTranslation();
  const [input, setInput] = useState('');
  const submit = () => actions.check(password, input);
  return (
    <>
      <Body>{t('password.check')}</Body>
      <PasswordInput label={t('password.check')} value={input} onChange={setInput} onSubmit={submit} />
      {failed && <Notice error texts={[t('password.saveFailed')]} />}
      <Button title={t('password.continue')} kind="primary" disabled={waiting || !isLastGroup(password, input)} onPress={submit} />
    </>
  );
}

function Busy({ step: { kind, done, total } }: StepProps<'busy'>) {
  const { t } = useTranslation();
  return (
    <Card>
      <Body>{kind === 'make' ? t('backup.making') : t('backup.restoring')}</Body>
      <View style={styles.track} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: total, now: done }}>
        <View style={[styles.bar, { width: `${total === 0 ? 0 : (100 * done) / total}%` }]} />
      </View>
      <Muted>{t('backup.progress', { done, total })}</Muted>
    </Card>
  );
}

/** Over the page: the finished export, and after sharing the question whether it was saved. */
function Ready({ step: { made, asking, failed }, waiting, onClose, actions }: StepProps<'save'> & { onClose: () => void }) {
  const { t } = useTranslation();
  const count = made.ids.length;
  if (asking) {
    return (
      <Dialog visible title={t('save.askTitle')} onCancel={() => actions.answerShared(made, false)}>
        <Body>{t('save.ask')}</Body>
        <Button title={t('save.yes')} kind="primary" onPress={() => actions.answerShared(made, true)} />
        <Button title={t('save.no')} onPress={() => actions.answerShared(made, false)} />
      </Dialog>
    );
  }
  return (
    <Dialog visible title={t('save.title')} onCancel={onClose}>
      <Body>{count === 1 ? t('save.readyOne') : t('save.ready', { count })}</Body>
      {failed && <Notice error texts={[t('save.failed')]} />}
      <ButtonRow>
        <Button shared icon="share" title={t('save.share')} kind="primary" disabled={waiting} onPress={() => actions.share(made)} />
      </ButtonRow>
      <Button title={t('save.dismiss')} disabled={waiting} onPress={onClose} />
    </Dialog>
  );
}

function Saved({ step: { made }, actions }: StepProps<'saved'>) {
  const { t } = useTranslation();
  const count = made.ids.length;
  return (
    <>
      <Card>
        <Display size={28} color={colors.limeText}>{t('save.done')}</Display>
        <Body>{count === 1 ? t('save.countOne') : t('save.count', { count })}</Body>
        <Muted>{made.name}</Muted>
      </Card>
      <Muted>{t('save.advice')}</Muted>
      <Button title={t('save.close')} kind="primary" onPress={actions.home} />
    </>
  );
}

function Unlock({ step: { picked, wrong }, waiting, actions }: StepProps<'unlock'>) {
  const { t } = useTranslation();
  const [input, setInput] = useState('');
  const submit = () => {
    if (input.trim()) actions.unlock(picked, input);
  };
  return (
    <>
      <Body>{t('restore.password')}</Body>
      {picked.name !== null && <Muted>{picked.name}</Muted>}
      <PasswordInput label={t('restore.password')} value={input} onChange={setInput} onSubmit={submit} />
      {wrong && <Notice error texts={[t('restore.wrong')]} />}
      <Button title={t('restore.start')} kind="primary" disabled={waiting || !input.trim()} onPress={submit} />
    </>
  );
}

function Restored({ step: { result }, onClose }: StepProps<'restored'> & { onClose: () => void }) {
  const { t } = useTranslation();
  const row = (label: string, value: number) => (
    <View style={styles.row} accessible accessibilityLabel={`${label} ${value}`}>
      <Body>{label}</Body>
      <Display size={28}>{value}</Display>
    </View>
  );
  return (
    <>
      <Card>
        <Display size={28} color={colors.limeText}>{t('restore.done')}</Display>
        {row(t('restore.added'), result.added)}
        {row(t('restore.present'), result.present)}
        {row(t('restore.failed'), result.failed)}
      </Card>
      {result.failed > 0 && (
        <Notice error texts={[result.failed === 1 ? t('restore.damagedOne') : t('restore.damaged', { count: result.failed })]} />
      )}
      <Button title={t('restore.toList')} kind="primary" onPress={onClose} />
    </>
  );
}

function Refused({ step: { code }, waiting, actions }: StepProps<'refused'>) {
  const { t } = useTranslation();
  const text = {
    notBackup: t('restore.notBackup'),
    unreadable: t('restore.unreadable'),
    tooNew: t('restore.tooNew'),
    noSpace: t('restore.noSpace'),
    damaged: t('restore.unreadable'),
    wrongPassword: t('restore.wrong'),
  }[code];
  return (
    <>
      <Notice error texts={[text]} />
      <Button title={t('restore.other')} kind="primary" disabled={waiting} onPress={actions.restore} />
    </>
  );
}

/** `onBack` returns to where the runner came from, `onClose` to the activities. */
type Props = { onBack: () => void; onClose: () => void; bottomInset: number };

export function BackupScreen({ onBack, onClose, bottomInset }: Props) {
  const { t } = useTranslation();
  const { step, waiting, isProtected, back, actions } = useBackup(onBack);
  const common = { waiting, actions };

  function content(): [title: string, body: ReactNode] {
    switch (step.name) {
      case 'home': return [t('backup.title'), <Home {...step} isProtected={isProtected} {...common} />];
      case 'password': return [t('password.title'), <Password step={step} {...common} />];
      case 'check': return [t('password.checkTitle'), <Check step={step} {...common} />];
      case 'busy': return [step.kind === 'make' ? t('backup.title') : t('restore.title'), <Busy step={step} {...common} />];
      case 'save': return [t('backup.title'), (
        <>
          <Home hasPassword={false} failed={false} isProtected={isProtected} {...common} />
          <Ready step={step} onClose={back} {...common} />
        </>
      )];
      case 'saved': return [t('backup.title'), <Saved step={step} {...common} />];
      case 'unlock': return [t('restore.title'), <Unlock step={step} {...common} />];
      case 'restored': return [t('restore.title'), <Restored step={step} {...common} onClose={onClose} />];
      case 'refused': return [t('restore.title'), <Refused step={step} {...common} />];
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
        <Page title={title} back={back} disabled={waiting}>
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
  muted: { color: colors.inkMuted },
  hint: { gap: space[3], padding: space[4], borderWidth: 1, borderColor: colors.lime, backgroundColor: colors.surface },
  warning: { color: colors.danger },
  password: {
    padding: space[4],
    borderWidth: 2,
    borderColor: colors.lime,
    backgroundColor: colors.limeSoft,
  },
  passwordText: { fontSize: 22, lineHeight: 32, letterSpacing: 1, textAlign: 'center' },
  track: { height: 8, backgroundColor: colors.surfaceRaised },
  bar: { height: 8, backgroundColor: colors.lime },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
