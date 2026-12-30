import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { UNITS, type Unit } from '../core/statistics';
import { Body } from './Text';
import { colors, space } from './tokens';

/** Between weeks and months. It looks small, but the space above and below it can be tapped too: together 48. */
export function UnitSwitch({ unit, onChoose }: { unit: Unit; onChoose: (unit: Unit) => void }) {
  const { t } = useTranslation();
  return (
    <View style={styles.units} accessibilityRole="radiogroup" accessibilityLabel={t('statistics.unit')}>
      {UNITS.map((of, i) => {
        const isChosen = of === unit;
        const name = t(`statistics.units.${of}`);
        return (
          <Pressable
            key={of} accessibilityRole="radio" accessibilityLabel={name} accessibilityState={{ checked: isChosen }} onPress={() => onChoose(of)}
            style={styles.touch}
          >
            <View style={[styles.unit, i === 0 ? styles.first : styles.last, isChosen && styles.chosen]}>
              <Body maxFontSizeMultiplier={1.3} style={[styles.text, isChosen && styles.chosenText]}>{name}</Body>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  units: { flexDirection: 'row', flexShrink: 0 },
  touch: { minHeight: 48, paddingTop: space[3], paddingBottom: space[2] },
  unit: { minHeight: 28, justifyContent: 'center', paddingHorizontal: 9, borderWidth: 1, borderColor: colors.lineStrong },
  first: { borderRightWidth: 0 },
  last: { borderLeftWidth: 0 },
  chosen: { backgroundColor: colors.line },
  text: { fontSize: 12, lineHeight: 18, color: colors.inkMuted },
  chosenText: { fontWeight: '800', color: colors.limeText },
});
