import { StyleSheet, TextInput } from 'react-native';
import { colors, fonts, space } from './tokens';

type Props = { label: string; value: string; onChange: (value: string) => void; onSubmit: () => void };

/** Shows what is typed: a backup password is long and entered once. The keyboard must not learn it. */
export function PasswordInput({ label, value, onChange, onSubmit }: Props) {
  return (
    <TextInput
      accessibilityLabel={label}
      value={value}
      onChangeText={onChange}
      onSubmitEditing={onSubmit}
      autoFocus
      autoCapitalize="characters"
      autoComplete="off"
      autoCorrect={false}
      importantForAutofill="no"
      keyboardType="visible-password"
      selectionColor={colors.lime}
      style={styles.input}
    />
  );
}

const styles = StyleSheet.create({
  input: {
    minHeight: 56,
    paddingHorizontal: space[4],
    paddingVertical: space[3],
    borderWidth: 2,
    borderColor: colors.focus,
    backgroundColor: colors.surface,
    color: colors.ink,
    fontFamily: fonts.sans,
    fontSize: 16,
  },
});
