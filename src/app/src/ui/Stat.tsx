import { StyleSheet, View } from 'react-native';
import { Muted } from './Page';
import { Display, Label } from './Text';
import { colors, space } from './tokens';

type Props = { label: string; value: string; unit?: string; main?: boolean; /** Goes to the next line when it does not fit, instead of sharing the width equally. */ wraps?: boolean };

export function Stat({ label, value, unit, main = false, wraps = false }: Props) {
  return (
    <View style={[styles.stat, wraps && styles.wraps]} accessible accessibilityLabel={[label, value, unit].filter(Boolean).join(' ')}>
      <Label style={styles.label}>{label}</Label>
      <View style={styles.value}>
        <Display size={main ? 48 : 28} color={main ? colors.limeText : undefined}>{value}</Display>
        {unit !== undefined && <Muted small>{unit}</Muted>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stat: { flex: 1, gap: space[1] },
  wraps: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto' },
  value: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: space[1] },
  label: { color: colors.inkMuted },
});
