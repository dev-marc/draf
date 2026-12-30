import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Body, Display } from './Text';
import { colors, space } from './tokens';

/** One size for the titles of all pages. */
export const TITLE_SIZE = 32;

/** Going back works with the button or gesture of Android: each screen listens to it. `icon` stands before the title, and `action` at the end of its line. */
export function Page({ title, icon, action, children }: { title: string; icon?: ReactNode; action?: ReactNode; children: ReactNode }) {
  return (
    <>
      <View style={styles.top}>
        {icon}
        <Display size={TITLE_SIZE} accessibilityRole="header" style={styles.title}>{title}</Display>
        {action}
      </View>
      {children}
    </>
  );
}

export const Card = ({ children }: { children: ReactNode }) => <View style={styles.card}>{children}</View>;

export const Muted = ({ small = false, children }: { small?: boolean; children: ReactNode }) => (
  <Body style={[styles.muted, small && styles.small]}>{children}</Body>
);

const styles = StyleSheet.create({
  top: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: space[3] },
  title: { flexShrink: 1, alignSelf: 'center' },
  card: {
    gap: space[3],
    padding: space[4],
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  muted: { color: colors.inkMuted },
  small: { fontSize: 13, lineHeight: 18 },
});
