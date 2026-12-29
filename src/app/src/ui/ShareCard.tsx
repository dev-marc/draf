import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { ActiveShare } from '../core/ports';
import { sharer } from '../platform/sharing';
import { Button } from './Button';
import { Dialog } from './Dialog';
import { Notice } from './Notice';
import { Card } from './Page';
import { ShareIcon } from './ShareIcon';
import { CopyButton, formatExpiry, LinkButtons } from './ShareLink';
import { Body, Label } from './Text';
import { space } from './tokens';

type Props = {
  runId: string;
  share: ActiveShare;
  /** Off on a page that has its own button for that. */
  canSend?: boolean;
  /** Tells that page when the link is being removed. */
  onBusy?: (busy: boolean) => void;
};

/** The link of a run that is online now. */
export function ShareCard({ runId, share, canSend = true, onBusy }: Props) {
  const { t, i18n } = useTranslation();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const cancel = () => setAsking(false);

  async function remove() {
    setAsking(false);
    setFailed(false);
    setBusy(true);
    onBusy?.(true);
    try {
      await sharer.remove(runId);
    } catch {
      setFailed(true);
      setBusy(false);
    } finally {
      onBusy?.(false);
    }
  }

  return (
    <View style={styles.section}>
      <Card>
        <View style={styles.head}>
          <Label accessibilityRole="header">{t('share.title')}</Label>
          <ShareIcon />
        </View>
        <Body>{t('share.online', { date: formatExpiry(share, i18n.language) })}</Body>
        {canSend ? <LinkButtons share={share} disabled={busy} /> : <CopyButton share={share} disabled={busy} />}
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
