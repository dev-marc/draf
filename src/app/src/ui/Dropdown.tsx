import { useRef, useState, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, useWindowDimensions, View, type ViewInstance } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from './Icon';
import { Arrow } from './Row';
import { Body, Label } from './Text';
import { colors, space } from './tokens';

const OPTION = 48;

export type Option<T> = { value: T; text: string; /** With less room, on the closed button. */ short?: string; icon?: (color: string) => ReactNode };

type Props<T> = {
  label: string;
  options: readonly Option<T>[];
  chosen: T;
  onChoose: (value: T) => void;
  /** The menu is wider than the button, so it starts at the side of the button that is at the edge of the page. */
  side?: 'left' | 'right';
};

/** A button with what is chosen. It opens a menu with everything that can be chosen. */
export function Dropdown<T extends string | null>({ label, options, chosen, onChoose, side = 'left' }: Props<T>) {
  const { t } = useTranslation();
  const window = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const button = useRef<ViewInstance>(null);
  const [place, setPlace] = useState({ x: space[4] as number, y: insets.top, width: 0, height: 0 });
  const [isOpen, setIsOpen] = useState(false);
  const close = () => setIsOpen(false);
  const current = options.find(({ value }) => value === chosen) ?? options[0]!;

  const highest = insets.top + space[2];
  const lowest = window.height - insets.bottom - space[2];
  const menuHeight = Math.min(options.length * (OPTION + 1) + 4, lowest - highest);
  // Below the button, or higher when it would not fit.
  const top = Math.max(highest, Math.min(place.y + place.height, lowest - menuHeight));

  function open(): void {
    // The page can be scrolled.
    button.current?.measureInWindow((x, y, width, height) => setPlace({ x, y, width, height }));
    setIsOpen(true);
  }

  return (
    <View style={styles.dropdown}>
      {/* The button has the same words. */}
      <Label style={styles.label} importantForAccessibility="no" numberOfLines={1}>{label}</Label>
      <View ref={button} collapsable={false}>
        <Pressable
          accessibilityRole="button" accessibilityLabel={t('statistics.chosen', { label, value: current.text })} accessibilityState={{ expanded: isOpen }}
          onPress={open} style={({ pressed }) => [styles.button, (pressed || isOpen) && styles.pressed]}
        >
          <Body style={[styles.text, styles.grow]} numberOfLines={1}>{current.short ?? current.text}</Body>
          <Arrow down={!isOpen} up={isOpen} />
        </Pressable>
      </View>
      <Modal visible={isOpen} transparent statusBarTranslucent navigationBarTranslucent onRequestClose={close}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('activity.closeMenu')} style={StyleSheet.absoluteFill} onPress={close} />
        <ScrollView
          accessibilityRole="radiogroup" accessibilityLabel={label}
          style={[
            styles.menu, { top, maxHeight: lowest - highest, minWidth: Math.max(216, place.width) },
            side === 'left' ? { left: place.x } : { right: window.width - place.x - place.width },
          ]}
        >
          {options.map(({ value, text, icon }, i) => {
            const isChosen = value === current.value;
            const color = isChosen ? colors.limeText : colors.ink;
            return (
              <Pressable
                key={value ?? ''} accessibilityRole="radio" accessibilityLabel={text} accessibilityState={{ checked: isChosen }}
                onPress={() => {
                  close();
                  onChoose(value);
                }}
                style={({ pressed }) => [styles.option, i > 0 && styles.line, pressed && styles.optionPressed]}
              >
                {icon?.(color)}
                <Body style={[styles.text, styles.grow, { color }]}>{text}</Body>
                {isChosen && <Icon name="check" color={color} />}
              </Pressable>
            );
          })}
        </ScrollView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  dropdown: { flex: 1, gap: space[1] },
  label: { fontSize: 11, letterSpacing: 0.3, color: colors.inkMuted },
  button: {
    minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: space[2], paddingLeft: space[3], paddingRight: 14,
    borderWidth: 2, borderColor: colors.lineStrong, backgroundColor: colors.surface,
  },
  pressed: { borderColor: colors.ink },
  text: { fontWeight: '800', fontSize: 14, lineHeight: 20 },
  grow: { flex: 1 },
  menu: { position: 'absolute', flexGrow: 0, backgroundColor: colors.surfaceRaised, borderWidth: 2, borderColor: colors.lineStrong },
  option: { minHeight: OPTION, flexDirection: 'row', alignItems: 'center', gap: space[3], paddingHorizontal: 14, paddingVertical: space[2] },
  line: { borderTopWidth: 1, borderTopColor: colors.lineStrong },
  optionPressed: { backgroundColor: colors.lineStrong },
});
