import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Muted } from './Page';
import { Label } from './Text';
import { colors, space } from './tokens';

/** Points to the page or window behind it. */
export const Arrow = ({ down = false }: { down?: boolean }) => <View style={[styles.arrow, down && styles.down]} />;

/** Opens another page. `icon` is decoration. */
export function Row({ title, status, icon, onOpen }: { title: string; status: string; icon?: ReactNode; onOpen: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${status}`}
      onPress={onOpen}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      {icon}
      <View style={styles.text}>
        <Label>{title}</Label>
        <Muted>{status}</Muted>
      </View>
      <Arrow />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingHorizontal: space[4],
    paddingVertical: space[3],
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  pressed: { borderColor: colors.ink },
  text: { flex: 1, gap: space[1] },
  arrow: {
    width: 10,
    height: 10,
    borderTopWidth: 2,
    borderRightWidth: 2,
    borderColor: colors.inkMuted,
    transform: [{ rotate: '45deg' }],
  },
  down: { marginTop: -6, marginRight: space[1], transform: [{ rotate: '135deg' }] },
});
