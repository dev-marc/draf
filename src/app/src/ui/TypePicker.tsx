import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { ACTIVITY_TYPES, type ActivityType } from '../core/activityType';
import { TypeIcon } from './Icon';
import { Label } from './Text';
import { colors, space } from './tokens';

const ROW = 4;
const ROWS = Array.from({ length: Math.ceil(ACTIVITY_TYPES.length / ROW) }, (_, i) => ACTIVITY_TYPES.slice(i * ROW, (i + 1) * ROW));

type Props = { chosen: ActivityType; onChoose: (type: ActivityType) => void; disabled: boolean };

/** Two rows of icons, with the name of the chosen type above it. */
export function TypePicker({ chosen, onChoose, disabled }: Props) {
  const { t } = useTranslation();
  return (
    <View style={styles.picker}>
      {/* The buttons have the names for a screen reader. */}
      <Label importantForAccessibility="no">
        {t('type.label')}: <Label style={styles.name}>{t(`type.${chosen}`)}</Label>
      </Label>
      <View style={styles.types} accessibilityRole="radiogroup" accessibilityLabel={t('type.title')}>
        {ROWS.map((row) => (
          <View key={row[0]} style={styles.row}>
            {row.map((type) => {
              const isChosen = type === chosen;
              return (
                <Pressable
                  key={type}
                  accessibilityRole="radio"
                  accessibilityLabel={t(`type.${type}`)}
                  accessibilityState={{ checked: isChosen, disabled }}
                  disabled={disabled}
                  onPress={() => onChoose(type)}
                  style={[styles.type, isChosen && styles.chosen]}
                >
                  <TypeIcon type={type} color={isChosen ? colors.onLime : colors.ink} size={28} />
                </Pressable>
              );
            })}
            {/* Keeps the types of a shorter row as wide as the others. */}
            {Array.from({ length: ROW - row.length }, (_, i) => <View key={i} style={styles.empty} />)}
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  picker: { gap: space[3] },
  name: { color: colors.limeText },
  types: { gap: space[2] },
  row: { flexDirection: 'row', gap: space[2] },
  empty: { flex: 1 },
  type: { flex: 1, height: 56, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.lineStrong },
  chosen: { backgroundColor: colors.lime, borderColor: colors.lime },
});
