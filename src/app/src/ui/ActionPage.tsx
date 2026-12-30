import type { ComponentProps, ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button } from './Button';
import type { Icon } from './Icon';
import { TITLE_SIZE } from './Page';
import { Display } from './Text';
import { colors, space } from './tokens';

type Props = {
  title: string;
  /** Of the button. */
  action: string;
  icon: ComponentProps<typeof Icon>['name'];
  /** There is nothing to do now. */
  disabled: boolean;
  onAction: () => void;
  bottomInset: number;
  /** Behind the page, and always within the screen. */
  behind?: ReactNode;
  children: ReactNode;
};

/** The title and the main button stay at the top. Going back works with the button or gesture of Android. */
export function ActionPage({ title, action, icon, disabled, onAction, bottomInset, behind, children }: Props) {
  return (
    <View style={styles.page}>
      {behind}
      <View style={styles.top}>
        <Display size={TITLE_SIZE} accessibilityRole="header" style={styles.title}>{title}</Display>
        <Button title={action} icon={icon} kind="primary" disabled={disabled} onPress={onAction} />
      </View>
      <ScrollView style={styles.page} contentContainerStyle={[styles.content, { paddingBottom: space[8] + bottomInset }]}>
        {children}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  // With large text, the button goes below the title.
  top: {
    flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: space[3],
    padding: space[4], paddingBottom: space[3], borderBottomWidth: 1, borderBottomColor: colors.line,
  },
  title: { alignSelf: 'center' },
  content: { padding: space[4], gap: space[6] },
});
