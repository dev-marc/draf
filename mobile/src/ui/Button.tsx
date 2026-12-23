import { Pressable, StyleSheet, type PressableProps } from 'react-native';
import { Label } from './Text';
import { colors, space } from './tokens';

type Props = Omit<PressableProps, 'style' | 'children'> & {
  title: string;
  kind?: 'primary' | 'secondary';
  /** The main actions are easy to hit while running. */
  large?: boolean;
};

export function Button({ title, kind = 'secondary', large = false, disabled, ...props }: Props) {
  const primary = kind === 'primary';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      {...props}
      style={({ pressed }) => [
        styles.button,
        large && styles.large,
        primary ? styles.primary : styles.secondary,
        pressed && (primary ? styles.primaryPressed : styles.secondaryPressed),
        disabled && styles.disabled,
      ]}
    >
      <Label style={[large && styles.largeLabel, primary && styles.primaryLabel]}>{title}</Label>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 48,
    paddingHorizontal: space[6],
    paddingVertical: space[2],
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  large: { minHeight: 80 },
  primary: { backgroundColor: colors.ctaBg },
  primaryPressed: { backgroundColor: colors.ink },
  secondary: { borderColor: colors.lineStrong },
  secondaryPressed: { borderColor: colors.ink },
  disabled: { opacity: 0.4 },
  primaryLabel: { color: colors.ctaInk },
  largeLabel: { fontSize: 20, lineHeight: 24 },
});
