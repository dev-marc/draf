import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Label } from './Text';
import { colors, space } from './tokens';

const ROW = 4;

type Props<T extends string> = {
  /** Before the name of what is chosen. */
  label: string;
  /** For a screen reader. */
  title: string;
  options: readonly T[];
  nameOf: (option: T) => string;
  icon: (option: T, color: string) => ReactNode;
  chosen: T;
  onChoose: (option: T) => void;
  disabled?: boolean;
};

/** Rows of icons, with the name of the chosen one above them. */
export function IconPicker<T extends string>({ label, title, options, nameOf, icon, chosen, onChoose, disabled = false }: Props<T>) {
  const rows = Array.from({ length: Math.ceil(options.length / ROW) }, (_, i) => options.slice(i * ROW, (i + 1) * ROW));
  return (
    <View style={styles.picker}>
      {/* The buttons have the names for a screen reader. */}
      <Label importantForAccessibility="no">
        {label}: {nameOf(chosen)}
      </Label>
      <View style={styles.options} accessibilityRole="radiogroup" accessibilityLabel={title}>
        {rows.map((row) => (
          <View key={row[0]} style={styles.row}>
            {row.map((option) => {
              const isChosen = option === chosen;
              return (
                <Pressable
                  key={option}
                  accessibilityRole="radio"
                  accessibilityLabel={nameOf(option)}
                  accessibilityState={{ checked: isChosen, disabled }}
                  disabled={disabled}
                  onPress={() => onChoose(option)}
                  style={[styles.option, isChosen && styles.chosen]}
                >
                  {icon(option, isChosen ? colors.onLime : colors.ink)}
                </Pressable>
              );
            })}
            {/* Keeps the options of a shorter row as wide as the others. */}
            {Array.from({ length: ROW - row.length }, (_, i) => <View key={i} style={styles.empty} />)}
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  picker: { gap: space[3] },
  options: { gap: space[2] },
  row: { flexDirection: 'row', gap: space[2] },
  empty: { flex: 1 },
  option: { flex: 1, height: 56, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.lineStrong },
  chosen: { backgroundColor: colors.lime, borderColor: colors.lime },
});
