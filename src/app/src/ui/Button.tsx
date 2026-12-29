import type { ComponentProps, ReactNode } from 'react';
import { Pressable, StyleSheet, View, type PressableProps } from 'react-native';
import { Icon } from './Icon';
import { Label } from './Text';
import { colors, space } from './tokens';

type Props = Omit<PressableProps, 'style' | 'children'> & {
  title: string;
  kind?: 'primary' | 'secondary' | 'danger';
  /** The main actions are easy to hit while running. */
  large?: boolean;
  /** Before the title. */
  icon?: ComponentProps<typeof Icon>['name'];
  /** Takes its part of a row of buttons. */
  shared?: boolean;
};

export function Button({ title, kind = 'secondary', large = false, icon, shared = false, disabled, ...props }: Props) {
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
        shared && styles.shared,
        primary ? styles.primary : styles.secondary,
        pressed && (primary ? styles.primaryPressed : styles.secondaryPressed),
        disabled && styles.disabled,
      ]}
    >
      {icon && <Icon name={icon} color={primary ? colors.ctaInk : colors.ink} />}
      <Label style={[styles.label, large && styles.largeLabel, primary && styles.primaryLabel, kind === 'danger' && styles.dangerLabel]}>{title}</Label>
    </Pressable>
  );
}

/** Side by side, or below each other when the text does not fit. */
export const ButtonRow = ({ children }: { children: ReactNode }) => <View style={styles.row}>{children}</View>;

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  button: {
    minHeight: 48,
    paddingHorizontal: space[6],
    paddingVertical: space[2],
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[2],
    borderWidth: 2,
    borderColor: 'transparent',
  },
  large: { minHeight: 80 },
  shared: { flexGrow: 1, paddingHorizontal: space[2] },
  primary: { backgroundColor: colors.ctaBg },
  primaryPressed: { backgroundColor: colors.ink },
  secondary: { borderColor: colors.lineStrong },
  secondaryPressed: { borderColor: colors.ink },
  disabled: { opacity: 0.4 },
  primaryLabel: { color: colors.ctaInk },
  dangerLabel: { color: colors.danger },
  /** Long titles can take two lines. */
  label: { flexShrink: 1, textAlign: 'center' },
  largeLabel: { fontSize: 20, lineHeight: 24 },
});
