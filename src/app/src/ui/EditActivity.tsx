import { useState } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import { useTranslation } from 'react-i18next';
import { editActivity, type Activity } from '../core/activity';
import type { ActivityType } from '../core/activityType';
import { cleanDescription, cleanName, defaultName, MAX_DESCRIPTION_LENGTH, MAX_NAME_LENGTH, nameOf } from '../core/runName';
import { cloud } from '../platform/cloud';
import { store } from '../platform/recorder';
import { Button } from './Button';
import { Dialog } from './Dialog';
import { Notice } from './Notice';
import { Muted } from './Page';
import { Label } from './Text';
import { colors, fonts, space } from './tokens';
import { TypePicker } from './TypePicker';

/** The label is above it, and has the same words. */
const Input = ({ label, style, ...props }: TextInputProps & { label: string }) => (
  <TextInput
    accessibilityLabel={label} autoCapitalize="sentences" autoComplete="off" importantForAutofill="no" selectionColor={colors.lime}
    placeholderTextColor={colors.inkMuted} style={[styles.input, style]} {...props}
  />
);

type Props = { activity: Activity; onEdited: (activity: Activity) => void; onClose: () => void };

/** One window for everything that the runner can change. */
export function EditActivity({ activity, onEdited, onClose }: Props) {
  const { t } = useTranslation();
  const { run } = activity;
  const [type, setType] = useState(run.type);
  const [name, setName] = useState(() => nameOf(run));
  const [description, setDescription] = useState(run.description ?? '');
  const [failed, setFailed] = useState(false);
  const given = defaultName({ ...run, type });

  function chooseType(next: ActivityType): void {
    // The name from Draf follows the type.
    if (name === given) setName(defaultName({ ...run, type: next }));
    setType(next);
  }

  function save(): void {
    const clean = cleanName(name);
    // The name from Draf is never stored.
    const edit = { type, name: clean === given ? null : clean, description: cleanDescription(description) };
    if (edit.type !== run.type || edit.name !== run.name || edit.description !== run.description) {
      try {
        onEdited(editActivity(store, activity, edit, Date.now()));
      } catch {
        return setFailed(true);
      }
      cloud.refresh();
    }
    onClose();
  }

  return (
    <Dialog visible isForm title={t('edit.title')} onCancel={onClose}>
      <TypePicker chosen={type} onChoose={chooseType} disabled={false} />
      {type !== run.type && <Muted small>{t('type.hint')}</Muted>}
      <View style={styles.field}>
        <Label importantForAccessibility="no">{t('edit.name')}</Label>
        {/* Empty gives the name from Draf back. */}
        <Input label={t('edit.name')} value={name} onChangeText={setName} placeholder={given} maxLength={MAX_NAME_LENGTH} returnKeyType="done" />
      </View>
      <View style={styles.field}>
        <View style={styles.head}>
          <Label importantForAccessibility="no">{t('edit.description')}</Label>
          <Muted small>{`${description.length} / ${MAX_DESCRIPTION_LENGTH}`}</Muted>
        </View>
        <Input
          label={t('edit.description')} value={description} onChangeText={setDescription} multiline maxLength={MAX_DESCRIPTION_LENGTH}
          style={styles.description}
        />
      </View>
      {failed && <Notice error texts={[t('edit.failed')]} />}
      <Button title={t('edit.save')} kind="primary" onPress={save} />
      <Button title={t('edit.cancel')} onPress={onClose} />
    </Dialog>
  );
}

const styles = StyleSheet.create({
  field: { gap: space[2] },
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' },
  input: {
    minHeight: 56, paddingHorizontal: space[4], paddingVertical: space[3], borderWidth: 2, borderColor: colors.lineStrong,
    backgroundColor: colors.surface, color: colors.ink, fontFamily: fonts.sans, fontSize: 16,
  },
  // Scrolls itself when the text is longer.
  description: { minHeight: 96, maxHeight: 160, textAlignVertical: 'top' },
});
