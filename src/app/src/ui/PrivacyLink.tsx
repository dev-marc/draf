import { Linking, Pressable, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import { SHARE_PRIVACY } from '../core/sharing/link';
import { Body } from './Text';

/** To the page about shared runs and the cloud backup. */
export function PrivacyLink() {
  const { t } = useTranslation();
  return (
    <Pressable
      accessibilityRole="link"
      hitSlop={{ top: 4, bottom: 20, left: 16, right: 32 }}
      style={styles.link}
      onPress={() => void Linking.openURL(SHARE_PRIVACY).catch(() => {})}
    >
      <Body style={styles.text}>{t('share.privacy')}</Body>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  link: { alignSelf: 'flex-start' },
  text: { textDecorationLine: 'underline' },
});
