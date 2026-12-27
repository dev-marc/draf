import { StyleSheet, View } from 'react-native';
import { Muted } from './Page';
import { Display, Label } from './Text';
import { colors, space } from './tokens';

type Props = { label: string; value: string; unit?: string; main?: boolean };

export function Stat({ label, value, unit, main = false }: Props) {
  return (
    <View style={styles.stat} accessible accessibilityLabel={[label, value, unit].filter(Boolean).join(' ')}>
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
  value: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: space[1] },
  label: { color: colors.inkMuted },
});
