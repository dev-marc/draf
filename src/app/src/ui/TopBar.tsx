import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Icon } from './Icon';
import { Label, Wordmark } from './Text';
import { colors, space } from './tokens';

/** The buttons look as tall as the logo, but react to a touch just outside them too. */
const TOUCH = 4;

type Props = { disabled: boolean; onGo: () => void; onStatistics: () => void; onSettings: () => void };

export function TopBar({ disabled, onGo, onStatistics, onSettings }: Props) {
  const { t } = useTranslation();
  const common = { accessibilityRole: 'button', accessibilityState: { disabled }, disabled, hitSlop: TOUCH } as const;
  return (
    <View style={styles.bar}>
      <Wordmark />
      <Pressable
        {...common}
        onPress={onGo}
        style={({ pressed }) => [styles.button, styles.go, pressed && styles.goPressed, disabled && styles.disabled]}
      >
        <Icon name="runner" color={colors.ctaInk} />
        <Label style={styles.goLabel} maxFontSizeMultiplier={1.3}>{t('record.start')}</Label>
      </Pressable>
      <Pressable
        {...common}
        accessibilityLabel={t('statistics.title')}
        onPress={onStatistics}
        style={({ pressed }) => [styles.button, styles.gear, pressed && styles.gearPressed, disabled && styles.disabled]}
      >
        <Icon name="chart" color={colors.ink} size={24} />
      </Pressable>
      <Pressable
        {...common}
        accessibilityLabel={t('settings.title')}
        onPress={onSettings}
        style={({ pressed }) => [styles.button, styles.gear, pressed && styles.gearPressed, disabled && styles.disabled]}
      >
        <Icon name="gear" color={colors.ink} size={24} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  // Room for the touch area, which cannot be larger than this view.
  bar: { flexDirection: 'row', alignItems: 'stretch', padding: TOUCH, margin: -TOUCH },
  button: { minHeight: 41, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', borderWidth: 2 },
  go: {
    marginLeft: 20,
    marginRight: 'auto',
    paddingHorizontal: 14,
    gap: 6,
    backgroundColor: colors.ctaBg,
    borderColor: colors.ctaBg,
  },
  goPressed: { backgroundColor: colors.ink, borderColor: colors.ink },
  goLabel: { fontSize: 16, lineHeight: 20, color: colors.ctaInk },
  gear: { width: 41, marginLeft: space[2], borderColor: colors.lineStrong },
  gearPressed: { borderColor: colors.ink },
  disabled: { opacity: 0.4 },
});
