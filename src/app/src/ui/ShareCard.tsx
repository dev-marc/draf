import { useState } from 'react';
import { StyleSheet, ToastAndroid, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { ActiveShare } from '../core/ports';
import { shareLink } from '../core/sharing/link';
import { copyText, sharer, shareText } from '../platform/sharing';
import { Button } from './Button';
import { Dialog } from './Dialog';
import { formatDate, formatTime } from './format';
import { Notice } from './Notice';
import { Card } from './Page';
import { ShareIcon } from './ShareIcon';
import { Body, Label } from './Text';
import { space } from './tokens';

/** The link of a run that is online now. */
export function ShareCard({ runId, share }: { runId: string; share: ActiveShare }) {
  const { t, i18n } = useTranslation();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const link = shareLink(share.id, share.key);
  const cancel = () => setAsking(false);
  // In the time zone of the phone: this is about now, not about where the run was.
  const offset = -new Date(share.expiresAt).getTimezoneOffset();
  const date = `${formatDate(share.expiresAt, offset, i18n.language)}, ${formatTime(share.expiresAt, offset, i18n.language)}`;

  async function copy() {
    if (await copyText(link)) ToastAndroid.show(t('share.copied'), ToastAndroid.SHORT);
  }

  async function remove() {
    setAsking(false);
    setFailed(false);
    setBusy(true);
    try {
      await sharer.remove(runId);
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }

  return (
    <View style={styles.section}>
      <Card>
        <View style={styles.head}>
          <Label accessibilityRole="header">{t('share.title')}</Label>
          <ShareIcon />
        </View>
        <Body>{t('share.online', { date })}</Body>
        <Button title={t('share.send')} kind="primary" disabled={busy} onPress={() => void shareText(link).catch(() => {})} />
        <Button title={t('share.copy')} disabled={busy} onPress={() => void copy().catch(() => {})} />
        <Button title={t('share.remove')} disabled={busy} onPress={() => setAsking(true)} />
      </Card>
      {failed && <Notice error texts={[t('share.removeFailed')]} />}
      <Dialog visible={asking} title={t('share.removeTitle')} onCancel={cancel}>
        <Body>{t('share.removeText')}</Body>
        <Button title={t('share.remove')} kind="primary" onPress={() => void remove()} />
        <Button title={t('share.cancel')} onPress={cancel} />
      </Dialog>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: space[6] },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
