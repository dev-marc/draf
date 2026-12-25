import { StyleSheet, View } from 'react-native';
import { colors } from './tokens';

export const StartMark = () => <View style={[styles.mark, styles.start]} />;
export const FinishMark = () => <View style={[styles.mark, styles.finish]} />;

const styles = StyleSheet.create({
  mark: { width: 14, height: 14, borderWidth: 1, borderColor: colors.bg },
  start: { backgroundColor: colors.lime },
  finish: { backgroundColor: colors.ink, borderRadius: 7 },
});
