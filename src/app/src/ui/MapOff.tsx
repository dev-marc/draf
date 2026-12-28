import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Body, Label } from './Text';
import { colors, space } from './tokens';

type Props = {
  onShowOnce: () => void;
  /** Without it there is no link: the settings cannot be opened during a recording. */
  onSettings?: () => void;
  /** Dark, on the green place of the map. */
  onGreen?: boolean;
};

/** Says that the map is off, and how to see it. Nothing contacts OpenStreetMap until the runner chooses. */
export function MapOff({ onShowOnce, onSettings, onGreen = false }: Props) {
  const { t } = useTranslation();
  const color = onGreen ? colors.onLime : colors.ink;
  return (
    <View style={[styles.off, onGreen && styles.center]}>
      <Body style={[styles.title, { color }]}>{t('record.mapOff')}</Body>
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button" onPress={onShowOnce}
          style={({ pressed }) => [styles.button, { borderColor: onGreen || pressed ? color : colors.lineStrong }, pressed && styles.pressed]}
        >
          <Label style={[styles.label, { color }]}>{t('route.once')}</Label>
        </Pressable>
        {onSettings && (
          <Pressable accessibilityRole="link" onPress={onSettings} style={styles.link}>
            <Body style={[styles.linkText, { color }]}>{t('route.settings')}</Body>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  off: { gap: space[2] },
  center: { alignItems: 'center' },
  title: { fontWeight: '800' },
  // Below each other when the text is large.
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', alignSelf: 'flex-start', columnGap: space[4] },
  button: { minHeight: 48, justifyContent: 'center', paddingHorizontal: space[6], paddingVertical: space[2], borderWidth: 2 },
  pressed: { opacity: 0.6 },
  label: { textAlign: 'center' },
  link: { minHeight: 48, justifyContent: 'center', paddingHorizontal: space[2] },
  linkText: { fontWeight: '800', fontSize: 13, lineHeight: 18, textDecorationLine: 'underline' },
});
