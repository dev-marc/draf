import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button } from './Button';
import { Body, Display } from './Text';
import { colors, space } from './tokens';

export function Page({ title, back, disabled = false, children }: {
  title: string; back: () => void; disabled?: boolean; children: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <>
      <View style={styles.top}>
        <Display size={28} accessibilityRole="header" style={styles.title}>
          {title}
        </Display>
        <Button title={t('page.back')} disabled={disabled} onPress={back} />
      </View>
      {children}
    </>
  );
}

export const Card = ({ children }: { children: ReactNode }) => <View style={styles.card}>{children}</View>;

export const Muted = ({ small = false, children }: { small?: boolean; children: ReactNode }) => (
  <Body style={[styles.muted, small && styles.small]}>{children}</Body>
);

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[4] },
  title: { flexShrink: 1, alignSelf: 'center' },
  card: {
    gap: space[3],
    padding: space[4],
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  muted: { color: colors.inkMuted },
  small: { fontSize: 13, lineHeight: 18 },
});
