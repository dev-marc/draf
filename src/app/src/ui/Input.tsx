import type { Ref } from 'react';
import { StyleSheet, TextInput, type TextInputInstance, type TextInputProps } from 'react-native';
import { colors, fonts, space } from './tokens';

/** The label is above it, and has the same words. */
export const Input = ({ label, style, ...props }: TextInputProps & { label: string; ref?: Ref<TextInputInstance> }) => (
  <TextInput
    accessibilityLabel={label} autoCapitalize="sentences" autoComplete="off" importantForAutofill="no" selectionColor={colors.lime}
    placeholderTextColor={colors.inkMuted} style={[styles.input, style]} {...props}
  />
);

const styles = StyleSheet.create({
  input: {
    minHeight: 56, paddingHorizontal: space[4], paddingVertical: space[3], borderWidth: 2, borderColor: colors.lineStrong,
    backgroundColor: colors.surface, color: colors.ink, fontFamily: fonts.sans, fontSize: 16,
  },
});
