import { useTranslation } from 'react-i18next';
import { Button } from './Button';
import { Dialog } from './Dialog';

type Props = { visible: boolean; onConfirm: () => void; onCancel: () => void };

export function StopDialog({ visible, onConfirm, onCancel }: Props) {
  const { t } = useTranslation();
  return (
    <Dialog visible={visible} title={t('stopDialog.title')} onCancel={onCancel}>
      <Button title={t('stopDialog.confirm')} kind="primary" onPress={onConfirm} />
      <Button title={t('stopDialog.cancel')} onPress={onCancel} />
    </Dialog>
  );
}
