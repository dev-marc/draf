import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { isSamePassword, type RestoreResult } from '../core/backup';
import { Button } from './Button';
import { Notice } from './Notice';
import { Card, Muted } from './Page';
import { PasswordFields } from './PasswordFields';
import { Body, Display, Label } from './Text';
import { colors, space } from './tokens';

/** What the export and the cloud backup have in common. */

type NewPasswordProps = {
  password: string; explanation: string; once: string; copied: boolean; waiting: boolean; onCopy: () => void; onSaved: () => void;
};

export function NewPassword({ password, explanation, once, copied, waiting, onCopy, onSaved }: NewPasswordProps) {
  const { t } = useTranslation();
  return (
    <>
      <Body>{explanation}</Body>
      <View style={styles.password}>
        <Label style={styles.passwordText} maxFontSizeMultiplier={1.3} accessibilityLabel={[...password].join(' ')}>
          {password.replace(/((?:\w{5}-){2})/g, '$1\n')}
        </Label>
      </View>
      <Button title={copied ? t('password.copied') : t('password.copy')} disabled={waiting} onPress={onCopy} />
      <Notice error texts={[once]} />
      <Muted>{t('password.offer')}</Muted>
      <Button title={t('password.saved')} kind="primary" onPress={onSaved} />
    </>
  );
}

type CheckProps = {
  password: string; savedAs: string; label: string; question: string; failed: boolean; waiting: boolean; onChecked: () => void;
};

export function PasswordCheck({ password, savedAs, label, question, failed, waiting, onChecked }: CheckProps) {
  const { t } = useTranslation();
  const [input, setInput] = useState('');
  const [isWrong, setIsWrong] = useState(false);
  const submit = () => {
    if (!input.trim()) return;
    const isRight = isSamePassword(password, input);
    setIsWrong(!isRight);
    if (isRight) onChecked();
  };
  return (
    <>
      <Body>{question}</Body>
      <PasswordFields savedAs={savedAs} label={label} value={input} waiting={waiting} onChange={setInput} onSubmit={submit} />
      {(isWrong || failed) && <Notice error texts={[t(isWrong ? 'restore.wrong' : 'password.saveFailed')]} />}
      <Button title={t('password.continue')} kind="primary" disabled={waiting || !input.trim()} onPress={submit} />
    </>
  );
}

export function Progress({ text, done, total }: { text: string; done: number; total: number }) {
  const { t } = useTranslation();
  return (
    <Card>
      <Body>{text}</Body>
      <View style={styles.track} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: total, now: done }}>
        <View style={[styles.bar, { width: `${total === 0 ? 0 : (100 * done) / total}%` }]} />
      </View>
      <Muted>{t('backup.progress', { done, total })}</Muted>
    </Card>
  );
}

export function Restored({ result, damaged, onClose }: { result: RestoreResult; damaged: string; onClose: () => void }) {
  const { t } = useTranslation();
  const failedImages = result.images?.failed ?? 0;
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
        {result.images !== undefined && result.images.completed > 0 && row(t('restore.completed'), result.images.completed)}
      </Card>
      {result.failed > 0 && <Notice error texts={[damaged]} />}
      {failedImages > 0 && <Notice error texts={[failedImages === 1 ? t('restore.failedImage') : t('restore.failedImages', { count: failedImages })]} />}
      <Button title={t('restore.toList')} kind="primary" onPress={onClose} />
    </>
  );
}

const styles = StyleSheet.create({
  password: { padding: space[4], borderWidth: 2, borderColor: colors.lime, backgroundColor: colors.limeSoft },
  passwordText: { fontSize: 22, lineHeight: 32, letterSpacing: 1, textAlign: 'center' },
  track: { height: 8, backgroundColor: colors.surfaceRaised },
  bar: { height: 8, backgroundColor: colors.lime },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
