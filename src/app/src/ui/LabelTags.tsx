import { StyleSheet, View } from 'react-native';
import { useLabelName } from './labels';
import { Body } from './Text';
import { colors, space } from './tokens';

/** The labels of an activity, inside something that already reads them out. */
export function LabelTags({ labels }: { labels: readonly string[] }) {
  const nameOf = useLabelName();
  return (
    <View style={styles.tags}>
      {labels.map(nameOf).map((name) => <Body key={name} style={styles.tag}>{name}</Body>)}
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
