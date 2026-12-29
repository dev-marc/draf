import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { Gear } from '../core/gear';
import { Button } from './Button';
import { Dialog } from './Dialog';
import { loadGear, useGearName } from './gear';
import { GearForm } from './GearForm';
import { GearIcon } from './Icon';
import { Notice } from './Notice';
import { Muted } from './Page';
import { Arrow } from './Row';
import { Body, Label } from './Text';
import { colors, space } from './tokens';

type OptionProps = { gear: Gear | null; isChosen: boolean; onChoose: () => void };

function Option({ gear, isChosen, onChoose }: OptionProps) {
  const { t } = useTranslation();
  const name = useGearName();
  const kind = gear?.name ? t(`gear.kinds.${gear.kind}`) : null;
  const text = gear ? name(gear) : t('gear.none');
  return (
    <Pressable
      accessibilityRole="radio" accessibilityLabel={kind ? `${text}, ${kind}` : text} accessibilityState={{ checked: isChosen }}
      onPress={onChoose} style={styles.option}
    >
      <View style={styles.icon}>{gear && <GearIcon kind={gear.kind} color={isChosen ? colors.limeText : colors.ink} size={28} />}</View>
      <View style={styles.text}>
        <Body style={isChosen && styles.strong}>{text}</Body>
        {kind && <Muted small>{kind}</Muted>}
      </View>
      <View style={[styles.dot, isChosen && styles.dotOn]} />
    </Pressable>
  );
}

type Props = { gear: Gear | null; onChoose: (gear: Gear | null) => void; disabled?: boolean };

/** One row with what is chosen. It opens the list, where the runner can also add gear. */
export function GearPicker({ gear, onChoose, disabled = false }: Props) {
  const { t } = useTranslation();
  const nameOf = useGearName();
  const [open, setOpen] = useState<'list' | 'form' | null>(null);
  const close = () => setOpen(null);
  const name = gear ? nameOf(gear) : t('gear.none');
  const list = open === 'list' ? loadGear() : null;

  function choose(next: Gear | null): void {
    onChoose(next);
    close();
  }

  return (
    <View style={styles.picker}>
      {/* The button has the same words. */}
      <Label importantForAccessibility="no">{t('gear.title')}</Label>
      <Pressable
        accessibilityRole="button" accessibilityLabel={t('gear.label', { name })} accessibilityState={{ disabled }} disabled={disabled}
        onPress={() => setOpen('list')} style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      >
        {gear && <GearIcon kind={gear.kind} color={colors.limeText} size={28} />}
        <Body style={[styles.text, styles.strong]} numberOfLines={2}>{name}</Body>
        <Arrow down />
      </Pressable>
      {open === 'list' && (
        <Dialog visible title={t('gear.title')} onCancel={close}>
          {list === null && <Notice error texts={[t('gear.readFailed')]} />}
          <ScrollView style={styles.list} accessibilityRole="radiogroup" accessibilityLabel={t('gear.title')}>
            <Option gear={null} isChosen={gear === null} onChoose={() => choose(null)} />
            {/* What is hidden is only there while it is chosen. */}
            {list?.filter(({ id, isHidden }) => !isHidden || id === gear?.id).map((of) => (
              <Option key={of.id} gear={of} isChosen={of.id === gear?.id} onChoose={() => choose(of)} />
            ))}
          </ScrollView>
          <Button title={t('gear.add')} onPress={() => setOpen('form')} />
          <Button title={t('gear.cancel')} onPress={close} />
        </Dialog>
      )}
      {open === 'form' && <GearForm gear={null} onSaved={choose} onClose={close} />}
    </View>
  );
}

const styles = StyleSheet.create({
  picker: { gap: space[2] },
  row: {
    minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: space[3], paddingHorizontal: space[4], paddingVertical: space[2],
    borderWidth: 2, borderColor: colors.lineStrong, backgroundColor: colors.surface,
  },
  pressed: { borderColor: colors.ink },
  list: { flexGrow: 0, flexShrink: 1 },
  option: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: space[3], paddingVertical: space[1], borderTopWidth: 1, borderTopColor: colors.line },
  icon: { width: 28 },
  text: { flex: 1 },
  strong: { fontWeight: '800' },
  dot: { width: 20, height: 20, borderWidth: 2, borderColor: colors.lineStrong, borderRadius: 10 },
  dotOn: { borderWidth: 6, borderColor: colors.lime },
});
