import { Linking, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button } from './Button';
import { Body } from './Text';
import { colors, space } from './tokens';

type Props = { texts: string[]; error?: boolean; withSettings?: boolean };

export function Notice({ texts, error = false, withSettings = false }: Props) {
  const { t } = useTranslation();
  return (
    <View style={[styles.card, error && styles.error]} accessibilityLiveRegion="polite">
      {texts.map((text) => (
        <Body key={text}>{text}</Body>
      ))}
      {withSettings && (
        <Button title={t('permission.settings')} onPress={() => void Linking.openSettings()} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: space[3],
    padding: space[4],
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  error: { borderWidth: 2, borderColor: colors.danger },
});
