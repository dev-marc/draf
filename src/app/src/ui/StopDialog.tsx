import { Modal, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button } from './Button';
import { Display } from './Text';
import { colors, space } from './tokens';

type Props = { visible: boolean; onConfirm: () => void; onCancel: () => void };

export function StopDialog({ visible, onConfirm, onCancel }: Props) {
  const { t } = useTranslation();
  return (
    <Modal visible={visible} transparent statusBarTranslucent navigationBarTranslucent onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        <View style={styles.dialog} accessibilityViewIsModal>
          <Display size={28} accessibilityRole="header">
            {t('stopDialog.title')}
          </Display>
          <Button title={t('stopDialog.confirm')} kind="primary" onPress={onConfirm} />
          <Button title={t('stopDialog.cancel')} onPress={onCancel} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'center', padding: space[6], backgroundColor: `${colors.bg}CC` },
  dialog: {
    gap: space[4],
    padding: space[6],
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
});
