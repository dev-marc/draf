import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { cleanGearName, GEAR_KINDS, MAX_GEAR_NAME_LENGTH, parseStartKm, type Gear, type GearInfo } from '../core/gear';
import { cloud } from '../platform/cloud';
import { newId, store } from '../platform/recorder';
import { Button } from './Button';
import { Dialog } from './Dialog';
import { useGearName } from './gear';
import { GearIcon } from './Icon';
import { IconPicker } from './IconPicker';
import { Input } from './Input';
import { Notice } from './Notice';
import { Muted } from './Page';
import { Body, Label } from './Text';
import { space } from './tokens';

type Props = {
  /** Null to add new gear. */
  gear: GearInfo | null;
  onSaved: (gear: Gear) => void;
  onDeleted?: () => void;
  onClose: () => void;
};

/** Adds, changes or deletes gear. */
export function GearForm({ gear, onSaved, onDeleted, onClose }: Props) {
  const { t } = useTranslation();
  const nameOf = useGearName();
  const [kind, setKind] = useState(gear?.kind ?? GEAR_KINDS[0]);
  const [name, setName] = useState(gear?.name ?? '');
  const [start, setStart] = useState(gear?.startKm ? String(gear.startKm) : '');
  const [isDeleting, setIsDeleting] = useState(false);
  const [problem, setProblem] = useState<'gear.startWrong' | 'settings.saveFailed' | null>(null);

  function save(): void {
    const startKm = parseStartKm(start);
    if (startKm === null) return setProblem('gear.startWrong');
    const edit = { id: gear?.id ?? newId(), kind, name: cleanGearName(name), startKm };
    if (gear && gear.kind === kind && gear.name === edit.name && gear.startKm === startKm) return onClose();
    let saved: Gear;
    try {
      saved = store.saveGear(edit, Date.now());
    } catch {
      return setProblem('settings.saveFailed');
    }
    cloud.refresh();
    onSaved(saved);
  }

  function remove({ id }: GearInfo): void {
    try {
      store.deleteGear(id, Date.now());
    } catch {
      setIsDeleting(false);
      return setProblem('settings.saveFailed');
    }
    cloud.refresh();
    onDeleted?.();
  }

  if (gear && isDeleting) {
    const { count } = gear;
    const values = { name: nameOf(gear), count };
    const cancel = () => setIsDeleting(false);
    return (
      <Dialog key="delete" visible title={t('gear.deleteTitle')} onCancel={cancel}>
        <Body>{count === 0 ? t('gear.deleteNone', values) : count === 1 ? t('gear.deleteOne', values) : t('gear.deleteText', values)}</Body>
        <Muted>{t('gear.deleteHint')}</Muted>
        <Button title={t('gear.delete')} kind="primary" onPress={() => remove(gear)} />
        <Button title={t('gear.cancel')} onPress={cancel} />
      </Dialog>
    );
  }
  return (
    <Dialog key="form" visible isForm title={t(gear ? 'gear.change' : 'gear.add')} onCancel={onClose}>
      <IconPicker
        label={t('gear.kind')} title={t('gear.kind')} options={GEAR_KINDS} nameOf={(of) => t(`gear.kinds.${of}`)} chosen={kind} onChoose={setKind}
        icon={(of, color) => <GearIcon kind={of} color={color} size={28} />}
      />
      <View style={styles.field}>
        <Label importantForAccessibility="no">{t('gear.name')}</Label>
        <Input
          label={t('gear.name')} value={name} onChangeText={setName} placeholder={t(`gear.kinds.${kind}`)} maxLength={MAX_GEAR_NAME_LENGTH}
          returnKeyType="done"
        />
      </View>
      <View style={styles.field}>
        <Label importantForAccessibility="no">{t('gear.start')}</Label>
        <Input
          label={t('gear.start')} accessibilityHint={t('gear.startHint')} value={start} onChangeText={setStart} placeholder="0" keyboardType="number-pad"
          maxLength={10} returnKeyType="done"
        />
        <Muted small>{t('gear.startHint')}</Muted>
      </View>
      {problem && <Notice error texts={[t(problem)]} />}
      <Button title={t('gear.save')} kind="primary" onPress={save} />
      {gear && <Button title={t('gear.delete')} kind="danger" onPress={() => setIsDeleting(true)} />}
      <Button title={t('gear.cancel')} onPress={onClose} />
    </Dialog>
  );
}

const styles = StyleSheet.create({ field: { gap: space[2] } });
