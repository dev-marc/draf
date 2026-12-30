import { useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, useWindowDimensions, View, type ViewInstance } from 'react-native';
import { useTranslation } from 'react-i18next';
import { stylesFor, type ImageStyle } from '../core/imageStyle';
import { Icon } from './Icon';
import { Arrow } from './Row';
import { Body, Label } from './Text';
import { colors, space } from './tokens';

const OPTION_HEIGHT = 48;
const BORDER = 2;

type Place = { left: number; width: number; top?: number; bottom?: number };

/** Below the row, or above it when only that has room. With large text, the options are higher. */
export function placeList(
  { x, y, width, height }: { x: number; y: number; width: number; height: number }, screen: number, fontScale: number, count = stylesFor(false).length,
): Place {
  const list = (count * OPTION_HEIGHT + 2 * BORDER) * Math.max(1, fontScale);
  const below = y + height;
  return { left: x, width, ...(below + list <= screen || y < list ? { top: below } : { bottom: screen - y }) };
}

/** One row with the chosen style. It opens a list right below it, or above it when there is no room. */
export function StylePicker({ style, options, onChoose }: { style: ImageStyle; options: readonly ImageStyle[]; onChoose: (style: ImageStyle) => void }) {
  const { t } = useTranslation();
  const { height: screen, fontScale } = useWindowDimensions();
  const row = useRef<ViewInstance>(null);
  const [place, setPlace] = useState<Place>({ left: space[4], width: 200, top: 0 });
  const [isOpen, setIsOpen] = useState(false);
  const close = () => setIsOpen(false);
  const name = t(`image.styles.${style}`);

  function open(): void {
    // The page can be scrolled.
    row.current?.measureInWindow((x, y, width, height) => setPlace(placeList({ x, y, width, height }, screen, fontScale, options.length)));
    setIsOpen(true);
  }

  return (
    <View style={styles.picker}>
      {/* The button has the same words. */}
      <Label importantForAccessibility="no">{t('image.style')}</Label>
      <Pressable
        ref={row} accessibilityRole="button" accessibilityLabel={t('image.styleLabel', { name })} accessibilityState={{ expanded: isOpen }}
        onPress={open} style={({ pressed }) => [styles.row, (pressed || isOpen) && styles.pressed]}
      >
        <Body style={styles.name}>{name}</Body>
        <Arrow down />
      </Pressable>
      <Modal visible={isOpen} transparent statusBarTranslucent navigationBarTranslucent onRequestClose={close}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('image.closeStyles')} style={StyleSheet.absoluteFill} onPress={close} />
        <View style={[styles.list, place]} accessibilityRole="radiogroup" accessibilityLabel={t('image.style')}>
          {options.map((option, i) => {
            const isChosen = option === style;
            return (
              <Pressable
                key={option} accessibilityRole="radio" accessibilityState={{ checked: isChosen }} accessibilityLabel={t(`image.styles.${option}`)}
                onPress={() => {
                  close();
                  onChoose(option);
                }}
                style={({ pressed }) => [styles.option, i > 0 && styles.line, pressed && styles.optionPressed]}
              >
                <Body style={[styles.name, isChosen && styles.chosen]}>{t(`image.styles.${option}`)}</Body>
                {isChosen && <Icon name="check" color={colors.limeText} size={20} />}
              </Pressable>
            );
          })}
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  picker: { gap: space[2] },
  row: {
    minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: space[3], paddingHorizontal: space[4], paddingVertical: space[2],
    borderWidth: BORDER, borderColor: colors.lineStrong, backgroundColor: colors.surface,
  },
  pressed: { borderColor: colors.ink },
  name: { flex: 1, fontWeight: '800' },
  list: { position: 'absolute', backgroundColor: colors.surfaceRaised, borderWidth: BORDER, borderColor: colors.lineStrong },
  option: { minHeight: OPTION_HEIGHT, flexDirection: 'row', alignItems: 'center', gap: space[3], paddingHorizontal: space[4], paddingVertical: space[2] },
  optionPressed: { backgroundColor: colors.lineStrong },
  line: { borderTopWidth: 1, borderTopColor: colors.lineStrong },
  chosen: { color: colors.limeText },
});
