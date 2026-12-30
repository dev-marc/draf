import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useLabelName } from './labels';
import { Body } from './Text';
import { colors, space } from './tokens';

type Props = { labels: readonly string[]; /** Inside something that already reads them out. */ isReadOut?: boolean };

/** The labels of an activity. Nothing without labels. */
export function LabelTags({ labels, isReadOut = false }: Props) {
  const { t } = useTranslation();
  const nameOf = useLabelName();
  if (labels.length === 0) return null;
  const names = labels.map(nameOf);
  return (
    <View style={styles.tags} accessible={!isReadOut} accessibilityLabel={isReadOut ? undefined : t('labels.of', { labels: names.join(', ') })}>
      {names.map((name) => <Body key={name} style={styles.tag}>{name}</Body>)}
    </View>
  );
}

const styles = StyleSheet.create({
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tag: {
    maxWidth: '100%', paddingHorizontal: space[2], paddingVertical: 3, backgroundColor: colors.limeSoft, color: colors.limeText,
    fontWeight: '800', fontSize: 13, lineHeight: 18,
  },
});
