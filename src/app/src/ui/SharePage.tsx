import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button } from './Button';
import { TITLE_SIZE } from './Page';
import { Display } from './Text';
import { colors, space } from './tokens';

type Props = {
  title: string;
  /** There is nothing to share now. */
  disabled: boolean;
  onShare: () => void;
  bottomInset: number;
  /** Behind the page, and always within the screen. */
  behind?: ReactNode;
  children: ReactNode;
};

/** The title and the share button stay at the top. Going back works with the button or gesture of Android. */
export function SharePage({ title, disabled, onShare, bottomInset, behind, children }: Props) {
  const { t } = useTranslation();
  return (
    <View style={styles.page}>
      {behind}
      <View style={styles.top}>
        <Display size={TITLE_SIZE} accessibilityRole="header" style={styles.title}>{title}</Display>
        <Button title={t('share.send')} icon="share" kind="primary" disabled={disabled} onPress={onShare} />
      </View>
      <ScrollView style={styles.page} contentContainerStyle={[styles.content, { paddingBottom: space[8] + bottomInset }]}>
        {children}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  // With large text, the button goes below the title.
  top: {
    flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: space[3],
    padding: space[4], paddingBottom: space[3], borderBottomWidth: 1, borderBottomColor: colors.line,
  },
  title: { alignSelf: 'center' },
  content: { padding: space[4], gap: space[6] },
});
