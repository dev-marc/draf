import { Pressable, StyleSheet, View } from 'react-native';
import { Body, Label } from './Text';
import { colors, space } from './tokens';

type Props = { title: string; on: boolean; onChange: (on: boolean) => void; strong?: boolean; disabled?: boolean };

/** Only the drawing: what is around it can be pressed. */
export const SwitchTrack = ({ on }: { on: boolean }) => (
  <View style={[styles.track, on && styles.trackOn]}>
    <View style={[styles.thumb, on && styles.thumbOn]} />
  </View>
);

/** Looks small, but is as easy to press as a button. */
export function Switch({ title, on, onChange, strong = false, disabled = false }: Props) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={title}
      accessibilityState={{ checked: on, disabled }}
      disabled={disabled}
      onPress={() => onChange(!on)}
      style={styles.switch}
    >
      {strong ? <Label style={styles.strong}>{title}</Label> : <Body style={styles.title}>{title}</Body>}
      <SwitchTrack on={on} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  switch: {
    minHeight: 48,
    marginVertical: -space[2],
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[4],
  },
  title: { flexShrink: 1, fontSize: 13, lineHeight: 18 },
  strong: { flexShrink: 1 },
  track: { width: 36, height: 20, padding: 2, borderWidth: 2, borderColor: colors.lineStrong, borderRadius: 10 },
  trackOn: { backgroundColor: colors.lime, borderColor: colors.lime },
  thumb: { width: 12, height: 12, borderRadius: 6, backgroundColor: colors.inkMuted },
  thumbOn: { backgroundColor: colors.onLime, marginLeft: 16 },
});
