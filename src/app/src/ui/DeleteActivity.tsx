import { useEffect, useState } from 'react';
import { ToastAndroid } from 'react-native';
import { useTranslation } from 'react-i18next';
import { cloud } from '../platform/cloud';
import { deleteImages } from '../platform/images';
import { store } from '../platform/recorder';
import { Button } from './Button';
import { Dialog } from './Dialog';
import { Body } from './Text';

type Props = { id: string; onClose: () => void; onFailed: () => void; onDeleted: () => void };

/** Where else the activity is. Null when that cannot be read. */
export function lookAtBackups(id: string) {
  try {
    const { state } = cloud.status();
    return {
      backedUp: store.isBackedUp(id),
      isInCloud: state === 'on' || state === 'locked',
    };
  } catch {
    return null;
  }
}

/** Asks before it deletes. */
export function DeleteActivity({ id, onClose, onFailed, onDeleted }: Props) {
  const { t } = useTranslation();
  const [found] = useState(() => lookAtBackups(id));

  useEffect(() => {
    if (!found) onFailed();
  }, [found]);

  function remove() {
    let images: string[];
    try {
      images = store.imagesOf(id);
      store.deleteRun(id);
    } catch {
      return onFailed();
    }
    deleteImages(images);
    cloud.refresh();
    ToastAndroid.show(t('deleteActivity.done'), ToastAndroid.SHORT);
    onDeleted();
  }

  if (!found) return null;
  const { backedUp, isInCloud } = found;
  return (
    <Dialog visible title={t('deleteActivity.title')} onCancel={onClose}>
      <Body>
        {isInCloud
          ? `${t('deleteActivity.cloud')} ${t(backedUp ? 'deleteActivity.cloudExport' : 'deleteActivity.cloudGone')}`
          : t(backedUp ? 'deleteActivity.backedUp' : 'deleteActivity.notBackedUp')}
      </Body>
      <Button title={t('deleteActivity.confirm')} kind="primary" onPress={remove} />
      <Button title={t('deleteActivity.cancel')} onPress={onClose} />
    </Dialog>
  );
}
