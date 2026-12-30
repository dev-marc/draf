import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Body, Label } from './Text';
import { colors, space } from './tokens';

/** Between all blocks on the page of an activity, also the cards. */
export const BLOCK_GAP = space[2];

type Props = { heading: string; /** What a screen reader says, in one go. */ label: string; icon?: ReactNode; children: ReactNode };

/** One detail of an activity. */
export const Tile = ({ heading, label, icon, children }: Props) => (
  <View style={styles.tile} accessible accessibilityLabel={label}>
    {icon !== undefined && <View style={styles.icon}>{icon}</View>}
    <View style={styles.text}>
      <Label style={styles.heading}>{heading}</Label>
      {children}
    </View>
  </View>
);

export const TileText = ({ children }: { children: string }) => <Body style={styles.value}>{children}</Body>;

/** Tiles that belong together. */
export const Tiles = ({ children }: { children: ReactNode }) => <View style={styles.tiles}>{children}</View>;

/** Side by side, or below each other when they do not fit, for example with large text. */
export const TileRow = ({ children }: { children: ReactNode }) => <View style={styles.row}>{children}</View>;

const styles = StyleSheet.create({
  tiles: { gap: BLOCK_GAP },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: BLOCK_GAP },
  tile: {
    flexGrow: 1, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line,
  },
  icon: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.limeSoft },
  // No flexGrow here: with it, React Native keeps the height of two lines for tiles that are side by side.
  text: { flexShrink: 1, gap: 2 },
  heading: { fontSize: 12, color: colors.inkMuted },
  value: { fontWeight: '800', fontSize: 14, lineHeight: 20 },
});
