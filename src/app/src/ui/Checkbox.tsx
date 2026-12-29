import { Pressable, StyleSheet, View } from 'react-native';
import { Icon } from './Icon';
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

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row', gap: space[3], padding: space[4],
    backgroundColor: colors.surface, borderWidth: 2, borderColor: colors.lineStrong,
  },
  checked: { borderColor: colors.lime },
  box: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.inkMuted },
  boxChecked: { backgroundColor: colors.lime, borderColor: colors.lime },
  title: { flex: 1 },
});
