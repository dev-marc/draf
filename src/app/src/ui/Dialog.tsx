import type { ReactNode } from 'react';
import { Modal, StyleSheet, View } from 'react-native';
import { Display } from './Text';
import { colors, space } from './tokens';

type Props = { visible: boolean; title: string; onCancel: () => void; /** Leaves room for the keyboard. */ atTop?: boolean; children: ReactNode };

export function Dialog({ visible, title, onCancel, atTop = false, children }: Props) {
  return (
    <Modal visible={visible} transparent statusBarTranslucent navigationBarTranslucent onRequestClose={onCancel}>
      <View style={[styles.backdrop, atTop && styles.top]}>
        <View style={styles.dialog} accessibilityViewIsModal>
          <Display size={28} accessibilityRole="header">
            {title}
          </Display>
          {children}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'center', padding: space[6], backgroundColor: `${colors.bg}CC` },
  top: { justifyContent: 'flex-start', paddingTop: 72 },
  dialog: {
    maxHeight: '100%',
    gap: space[4],
    padding: space[6],
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
});
