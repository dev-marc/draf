import { ToastAndroid } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { ActiveShare } from '../core/ports';
import { shareLink } from '../core/sharing/link';
import { copyText, shareText } from '../platform/sharing';
import { Button, ButtonRow } from './Button';
import { Dialog } from './Dialog';
import { formatDate, formatTime } from './format';
import { Body } from './Text';

/** Until when the link works, in the time zone of the phone: this is about now, not about where the run was. */
export function formatExpiry({ expiresAt }: ActiveShare, locale: string): string {
  const offset = -new Date(expiresAt).getTimezoneOffset();
  return `${formatDate(expiresAt, offset, locale)}, ${formatTime(expiresAt, offset, locale)}`;
}

type LinkProps = { share: ActiveShare; disabled?: boolean; /** Next to a more important button. */ plain?: boolean };

export function LinkButtons({ share, disabled = false, plain = false }: LinkProps) {
  const { t } = useTranslation();
  const link = shareLink(share.id, share.key);

  async function copy() {
    if (await copyText(link)) ToastAndroid.show(t('share.copied'), ToastAndroid.SHORT);
  }

  return (
    <ButtonRow>
      <Button
        shared icon="copy" title={t('share.copyShort')} accessibilityLabel={t('share.copy')}
        disabled={disabled} onPress={() => void copy().catch(() => {})}
      />
      <Button
        shared icon="share" title={t('share.send')} kind={plain ? undefined : 'primary'}
        disabled={disabled} onPress={() => void shareText(link).catch(() => {})}
      />
    </ButtonRow>
  );
}

/** Once for every new link. */
export function LinkReady({ share, onClose }: { share: ActiveShare; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  return (
    <Dialog visible title={t('share.ready')} onCancel={onClose}>
      <Body>{t('share.readyText', { date: formatExpiry(share, i18n.language) })}</Body>
      <LinkButtons share={share} />
      <Button title={t('share.close')} onPress={onClose} />
    </Dialog>
  );
}
