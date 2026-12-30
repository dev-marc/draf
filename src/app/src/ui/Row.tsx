import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Muted } from './Page';
import { Label } from './Text';
import { colors, space } from './tokens';

/** Points to the page or window behind it, or to what is below it: `up` when that is open. */
export const Arrow = ({ down = false, up = false }: { down?: boolean; up?: boolean }) => <View style={[styles.arrow, up ? styles.up : down && styles.down]} />;

/** Opens another page. `icon` is decoration. `compact` takes less room. */
export function Row({ title, status, icon, compact = false, onOpen }: { title: string; status: string; icon?: ReactNode; compact?: boolean; onOpen: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${status}`}
      onPress={onOpen}
      style={({ pressed }) => [styles.row, compact && styles.compact, pressed && styles.pressed]}
    >
      {icon}
      <View style={styles.text}>
        <Label>{title}</Label>
        <Muted small={compact}>{status}</Muted>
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
  compact: { minHeight: 64, gap: 14, paddingVertical: 10 },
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
  up: { marginTop: 5, marginRight: space[1], transform: [{ rotate: '-45deg' }] },
  down: { marginTop: -6, marginRight: space[1], transform: [{ rotate: '135deg' }] },
});
