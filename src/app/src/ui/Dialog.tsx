import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, ScrollView, StyleSheet, View } from 'react-native';
import { Display } from './Text';
import { colors, space } from './tokens';

type Props = { visible: boolean; title: string; onCancel: () => void; /** For a dialog with text fields or much text: stays above the keyboard, and scrolls. */ isForm?: boolean; children: ReactNode };

export function Dialog({ visible, title, onCancel, isForm = false, children }: Props) {
  return (
    <Modal visible={visible} transparent statusBarTranslucent navigationBarTranslucent onRequestClose={onCancel}>
      <KeyboardAvoidingView behavior="padding" enabled={isForm} style={styles.fill}>
        <View style={[styles.backdrop, isForm && styles.form]}>
          <View style={styles.dialog} accessibilityViewIsModal>
            <Display size={28} accessibilityRole="header">
              {title}
            </Display>
            {isForm ? (
              <ScrollView style={styles.scroll} contentContainerStyle={styles.fields} keyboardShouldPersistTaps="handled">{children}</ScrollView>
            ) : children}
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'center', padding: space[6], backgroundColor: `${colors.bg}CC` },
  fill: { flex: 1 },
  /** Below the status bar. */
  form: { paddingTop: space[12] },
  scroll: { flexGrow: 0, flexShrink: 1 },
  fields: { gap: space[4] },
  dialog: {
    maxHeight: '100%',
    gap: space[4],
    padding: space[6],
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
});
