import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { MAX_LABELS } from '../core/labels';
import { Icon } from './Icon';
import { useLabelName } from './labels';
import { NewLabel } from './NewLabel';
import { Muted } from './Page';
import { Body, Label } from './Text';
import { colors, space } from './tokens';

type Props = {
  /** All that can be chosen, in the order of the screen. */
  labels: readonly string[];
  chosen: readonly string[];
  onToggle: (label: string) => void;
  /** What the runner types for a new label. Null when they are not making one. */
  typing: string | null;
  onTyping: (text: string) => void;
  onAdd: () => void;
  /** There are three, with the one that the runner types. */
  isFull: boolean;
};

export function LabelPicker({ labels, chosen, onToggle, typing, onTyping, onAdd, isFull }: Props) {
  const { t } = useTranslation();
  const nameOf = useLabelName();
  return (
    <View style={styles.picker}>
      <View style={styles.head}>
        <Label accessibilityRole="header">{t('labels.title')}</Label>
        <Muted small>{`${chosen.length} / ${MAX_LABELS}`}</Muted>
      </View>
      {labels.length > 0 && (
        <View style={styles.labels}>
          {labels.map((label) => {
            const isChosen = chosen.includes(label);
            const disabled = isFull && !isChosen;
            return (
              <Pressable
                key={label} accessibilityRole="checkbox" accessibilityLabel={nameOf(label)} accessibilityState={{ checked: isChosen, disabled }}
                disabled={disabled} onPress={() => onToggle(label)}
                style={[styles.label, isChosen && styles.chosen, disabled && styles.disabled]}
              >
                {isChosen && <Icon name="check" color={colors.limeText} size={18} weight={2.4} />}
                <Body style={[styles.text, isChosen && styles.chosenText]}>{nameOf(label)}</Body>
              </Pressable>
            );
          })}
        </View>
      )}
      {isFull && <Muted small>{t('labels.max', { count: MAX_LABELS })}</Muted>}
      {typing !== null && chosen.length < MAX_LABELS ? (
        <NewLabel text={typing} onChange={onTyping} onAdd={onAdd} />
      ) : (
        <Pressable
          accessibilityRole="button" accessibilityState={{ disabled: isFull }} disabled={isFull} onPress={() => onTyping('')}
          style={[styles.new, isFull && styles.disabled]}
        >
          <Icon name="plus" color={colors.limeText} size={18} weight={2.4} />
          <Body style={[styles.text, styles.chosenText]}>{t('labels.new')}</Body>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  picker: { gap: space[2] },
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' },
  labels: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  label: {
    maxWidth: '100%', minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: space[3], borderWidth: 2, borderColor: colors.lineStrong,
  },
  chosen: { backgroundColor: colors.limeSoft, borderColor: colors.lime },
  text: { flexShrink: 1, fontWeight: '800', fontSize: 13, lineHeight: 18 },
  chosenText: { color: colors.limeText },
  disabled: { opacity: 0.4 },
  new: { minHeight: 48, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, paddingRight: space[3] },
});
