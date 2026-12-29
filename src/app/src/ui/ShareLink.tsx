import { ToastAndroid } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { ActiveShare } from '../core/ports';
import { shareLink } from '../core/sharing/link';
import { copyText, shareText } from '../platform/sharing';
import { Button, ButtonRow } from './Button';
import { formatDate, formatTime } from './format';

/** Until when the link works, in the time zone of the phone: this is about now, not about where the run was. */
export function formatExpiry({ expiresAt }: ActiveShare, locale: string): string {
  const offset = -new Date(expiresAt).getTimezoneOffset();
  return `${formatDate(expiresAt, offset, locale)}, ${formatTime(expiresAt, offset, locale)}`;
}

type LinkProps = { share: ActiveShare; disabled?: boolean; /** Next to another button. */ shared?: boolean };

export function CopyButton({ share, disabled = false, shared = false }: LinkProps) {
  const { t } = useTranslation();

  async function copy() {
    if (await copyText(shareLink(share.id, share.key))) ToastAndroid.show(t('share.copied'), ToastAndroid.SHORT);
  }

  return (
    <Button
      shared={shared} icon="copy" title={t(shared ? 'share.copyShort' : 'share.copy')} accessibilityLabel={t('share.copy')}
      disabled={disabled} onPress={() => void copy().catch(() => {})}
    />
  );
}

/** Opens Android's share menu. When that fails, the button is still there. */
export const sendLink = ({ id, key }: ActiveShare): void => void shareText(shareLink(id, key)).catch(() => {});

export function LinkButtons({ share, disabled = false }: { share: ActiveShare; disabled?: boolean }) {
  const { t } = useTranslation();
  return (
    <ButtonRow>
      <CopyButton shared share={share} disabled={disabled} />
      <Button shared icon="share" title={t('share.send')} kind="primary" disabled={disabled} onPress={() => sendLink(share)} />
    </ButtonRow>
  );
}
