import { useState } from 'react';
import { StyleSheet, ToastAndroid, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { store } from '../platform/recorder';
import { Button } from './Button';
import { Dialog } from './Dialog';
import { Notice } from './Notice';
import { Body } from './Text';
import { space } from './tokens';

type Props = {
  id: string;
  onDeleted: () => void;
  /** The message is below the button, so it can be off the screen. */
  onFailureShown: () => void;
};

export function DeleteActivity({ id, onDeleted, onFailureShown }: Props) {
  const { t } = useTranslation();
  const [asking, setAsking] = useState(false);
  const [backedUp, setBackedUp] = useState(false);
  const [failed, setFailed] = useState(false);
  const cancel = () => setAsking(false);

  function ask() {
    setFailed(false);
    try {
      setBackedUp(store.isBackedUp(id));
      setAsking(true);
    } catch {
      setFailed(true);
    }
  }

  function remove() {
    setAsking(false);
    try {
      store.deleteRun(id);
    } catch {
      return setFailed(true);
    }
    ToastAndroid.show(t('deleteActivity.done'), ToastAndroid.SHORT);
    onDeleted();
  }

  return (
    <View style={styles.section}>
      <Button title={t('deleteActivity.open')} onPress={ask} />
      {failed && (
        <View onLayout={onFailureShown}>
          <Notice error texts={[t('deleteActivity.failed')]} />
        </View>
      )}
      <Dialog visible={asking} title={t('deleteActivity.title')} onCancel={cancel}>
        <Body>{backedUp ? t('deleteActivity.backedUp') : t('deleteActivity.notBackedUp')}</Body>
        <Button title={t('deleteActivity.confirm')} kind="primary" onPress={remove} />
        <Button title={t('deleteActivity.cancel')} onPress={cancel} />
      </Dialog>
    </View>
  );
}

const styles = StyleSheet.create({ section: { gap: space[6] } });
