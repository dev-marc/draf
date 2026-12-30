import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Icon } from './Icon';
import { Muted } from './Page';
import { Body } from './Text';
import { colors, space } from './tokens';

type Props = { title: string; checked: boolean; onChange: (checked: boolean) => void };

/** To confirm something. A choice that can be on or off is a Switch. */
export function Checkbox({ title, checked, onChange }: Props) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={title}
      accessibilityState={{ checked }}
      onPress={() => onChange(!checked)}
      style={[styles.row, checked && styles.checked]}
    >
      <View style={[styles.box, checked && styles.boxChecked]}>{checked && <Icon name="check" color={colors.onLime} />}</View>
      <Body style={styles.title}>{title}</Body>
    </Pressable>
  );
}

type RowProps = Props & { detail: string; count: string; /** Something that the runner can change in it. */ action?: ReactNode };

/** One of a list of things that the runner can leave out. */
export function CheckRow({ title, detail, count, checked, onChange, action }: RowProps) {
  return (
    <View style={styles.listRow}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityLabel={`${title}, ${detail}, ${count}`}
        accessibilityState={{ checked }}
        onPress={() => onChange(!checked)}
        style={styles.listCheck}
      >
        <View style={[styles.box, checked && styles.boxChecked]}>{checked && <Icon name="check" color={colors.onLime} />}</View>
        <View style={styles.title}>
          <Body style={[styles.name, !checked && styles.off]}>{title}</Body>
          <Muted small>{detail}</Muted>
        </View>
        <Body style={!checked && styles.off}>{count}</Body>
      </Pressable>
      {action}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row', gap: space[3], padding: space[4],
    backgroundColor: colors.surface, borderWidth: 2, borderColor: colors.lineStrong,
  },
  checked: { borderColor: colors.lime },
  box: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.inkMuted },
  boxChecked: { backgroundColor: colors.lime, borderColor: colors.lime },
  title: { flex: 1 },
  listRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space[3], borderBottomWidth: 1, borderBottomColor: colors.line },
  listCheck: { flex: 1, minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: space[3], paddingVertical: space[2] },
  name: { fontWeight: '800' },
  off: { color: colors.inkMuted },
});
