import { StyleSheet, Text as NativeText, View, type TextProps } from 'react-native';
import { useTranslation } from 'react-i18next';
import { colors, fonts, skew, space } from './tokens';

/** Slanted Anton in capitals. */
export function Display({ size, color = colors.ink, style, ...props }: TextProps & { size: number; color?: string }) {
  return (
    <NativeText
      maxFontSizeMultiplier={1.3}
      {...props}
      style={[styles.display, { fontSize: size, lineHeight: size * 1.05, color }, style]}
    />
  );
}

export function Label({ style, ...props }: TextProps) {
  return <NativeText {...props} style={[styles.label, style]} />;
}

export function Body({ style, ...props }: TextProps) {
  return <NativeText {...props} style={[styles.body, style]} />;
}

export function Wordmark() {
  const { t } = useTranslation();
  return (
    <View style={styles.wordmark} accessible accessibilityRole="header" accessibilityLabel={t('app.name')}>
      <Display size={32} color={colors.limeText}>
        {t('app.name')}
      </Display>
      <View style={styles.bar} />
    </View>
  );
}

const styles = StyleSheet.create({
  display: {
    alignSelf: 'flex-start',
    fontFamily: fonts.display,
    fontWeight: '400',
    includeFontPadding: false,
    textTransform: 'uppercase',
    transform: [{ skewX: skew.display }],
    transformOrigin: 'left bottom',
  },
  label: {
    fontFamily: fonts.sans,
    fontWeight: '800',
    fontSize: 13,
    lineHeight: 16,
    letterSpacing: 0.52,
    textTransform: 'uppercase',
    color: colors.ink,
  },
  body: { fontFamily: fonts.sans, fontWeight: '400', fontSize: 16, lineHeight: 24, color: colors.ink },
  wordmark: { alignSelf: 'flex-start' },
  bar: { height: 3, marginTop: space[1], backgroundColor: colors.limeText, transform: [{ skewX: skew.bar }] },
});
