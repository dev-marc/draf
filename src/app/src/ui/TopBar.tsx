import type { ComponentProps, ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Icon } from './Icon';
import { Label, Wordmark } from './Text';
import { colors, space } from './tokens';

/** The buttons look as tall as the logo, but react to a touch just outside them too. */
const TOUCH = 4;

type IconButtonProps = { label: string; /** `shareImage` is a small share icon in front of an image. */
  icon: ComponentProps<typeof Icon>['name'] | 'shareImage'; disabled?: boolean; isOpen?: boolean; onPress: () => void };

/** A square button in the bar. */
export function BarButton({ label, icon, disabled = false, isOpen, onPress }: IconButtonProps) {
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled, expanded: isOpen }}
      disabled={disabled} hitSlop={TOUCH} onPress={onPress}
      style={({ pressed }) => [styles.button, styles.square, pressed && styles.squarePressed, disabled && styles.disabled]}
    >
      {icon === 'shareImage' ? (
        <>
          <View style={styles.back}><Icon name="image" color={colors.inkMuted} size={26} weight={1.8} /></View>
          <View style={styles.front}><Icon name="share" color={colors.limeText} size={17} weight={2.6} /></View>
        </>
      ) : (
        <Icon name={icon} color={colors.ink} size={24} />
      )}
    </Pressable>
  );
}

/** The logo at the left, and what belongs to the page at the right. */
export function Bar({ children }: { children: ReactNode }) {
  return (
    <View style={styles.bar}>
      <Wordmark />
      {children}
    </View>
  );
}

type Props = { disabled: boolean; onGo: () => void; onStatistics: () => void; onSettings: () => void };

export function TopBar({ disabled, onGo, onStatistics, onSettings }: Props) {
  const { t } = useTranslation();
  return (
    <Bar>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled }}
        disabled={disabled}
        hitSlop={TOUCH}
        onPress={onGo}
        style={({ pressed }) => [styles.button, styles.go, pressed && styles.goPressed, disabled && styles.disabled]}
      >
        <Icon name="rocket" color={colors.ctaInk} />
        <Label style={styles.goLabel} maxFontSizeMultiplier={1.3}>{t('record.start')}</Label>
      </Pressable>
      <BarButton label={t('statistics.title')} icon="chart" disabled={disabled} onPress={onStatistics} />
      <BarButton label={t('settings.title')} icon="gear" disabled={disabled} onPress={onSettings} />
    </Bar>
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
  square: { width: 41, marginLeft: space[2], borderColor: colors.lineStrong },
  back: { position: 'absolute', left: 3, top: 3 },
  front: { position: 'absolute', right: 1, bottom: 1, padding: 1, backgroundColor: colors.bg },
  squarePressed: { borderColor: colors.ink },
  disabled: { opacity: 0.4 },
});
