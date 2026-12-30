import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { formatGearKm } from './format';
import { Muted } from './Page';
import { Arrow } from './Row';
import { Display, Label } from './Text';
import { colors, space } from './tokens';

/** How many activities there are, in words. */
export function useCount(): (count: number) => string {
  const { t } = useTranslation();
  return (count) => (count === 0 ? t('gear.noActivities') : count === 1 ? t('statistics.countOne') : t('statistics.count', { count }));
}

type Props = { icon: ReactNode; name: string; /** Beside the name. */ about?: string | undefined; distanceM: number; count: number; onOpen: () => void };

/** The kilometres of a type, a piece of gear or a label. It opens the page with everything about it. */
export function TotalRow({ icon, name, about, distanceM, count, onOpen }: Props) {
  const { t, i18n } = useTranslation();
  const total = t('record.km', { value: formatGearKm(distanceM, i18n.language) });
  const activities = useCount()(count);
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={[name, about, total, activities].filter(Boolean).join(', ')} onPress={onOpen}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      {icon}
      <View style={styles.text}>
        <View style={styles.line}>
          <Label style={styles.name}>{name}</Label>
          {about !== undefined && <Muted small>{about}</Muted>}
        </View>
        <View style={styles.line}>
          <Display size={22} color={colors.limeText}>{total}</Display>
          <Muted small>{activities}</Muted>
        </View>
      </View>
      <Arrow />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: space[4], paddingVertical: 10,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line,
  },
  pressed: { borderColor: colors.ink },
  text: { flex: 1, gap: 2 },
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', columnGap: 10 },
  name: { flexShrink: 1, lineHeight: 18 },
});
