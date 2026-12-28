import { Linking, Pressable, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Body } from './Text';
import { mapColors } from './tokens';

const COPYRIGHT_URL = 'https://www.openstreetmap.org/copyright';

/** OpenStreetMap requires this on every map. */
export function MapAttribution() {
  const { t } = useTranslation();
  return (
    <Pressable
      style={styles.attribution}
      hitSlop={{ top: 30, left: 16 }}
      accessibilityRole="link"
      onPress={() => void Linking.openURL(COPYRIGHT_URL).catch(() => {})}
    >
      <Body style={styles.text}>{t('route.attribution')}</Body>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  attribution: { position: 'absolute', right: 0, bottom: 0, paddingHorizontal: 6, backgroundColor: '#FFFFFFE0' },
  text: { fontSize: 12, lineHeight: 18, color: mapColors.line },
});
