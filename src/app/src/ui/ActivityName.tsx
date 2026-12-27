import { useState } from 'react';
import { Pressable, StyleSheet, TextInput } from 'react-native';
import { useTranslation } from 'react-i18next';
import { cleanName, defaultName, MAX_NAME_LENGTH, nameOf } from '../core/runName';
import type { RunSummary } from '../core/types';
import { cloud } from '../platform/cloud';
import { store } from '../platform/recorder';
import { Button } from './Button';
import { Dialog } from './Dialog';
import { Icon } from './Icon';
import { Notice } from './Notice';
import { Muted } from './Page';
import { colors, fonts, space } from './tokens';

type Props = { run: RunSummary; onRenamed: (name: string | null) => void };

function NameDialog({ run, onRenamed, onClose }: Props & { onClose: () => void }) {
  const { t } = useTranslation();
  const [text, setText] = useState(() => nameOf(run));
  const [failed, setFailed] = useState(false);
  const given = defaultName(run);

  function save(): void {
    const clean = cleanName(text);
    // The name from Draf is never stored.
    const name = clean === given ? null : clean;
    if (name !== run.name) {
      try {
        store.renameRun(run.id, name, Date.now());
      } catch {
        return setFailed(true);
      }
      cloud.refresh();
      onRenamed(name);
    }
    onClose();
  }

  return (
    <Dialog visible atTop title={t('name.title')} onCancel={onClose}>
      <TextInput
        accessibilityLabel={t('name.title')} value={text} onChangeText={setText} onSubmitEditing={save}
        autoFocus autoCapitalize="sentences" autoComplete="off" importantForAutofill="no" maxLength={MAX_NAME_LENGTH}
        returnKeyType="done" selectionColor={colors.lime} style={styles.input}
      />
      <Muted small>{t('name.hint', { name: given })}</Muted>
      {failed && <Notice error texts={[t('name.failed')]} />}
      <Button title={t('name.save')} kind="primary" onPress={save} />
      <Button title={t('name.cancel')} onPress={onClose} />
    </Dialog>
  );
}

/** The pencil next to the name of a run. */
export function RenameButton({ run, onRenamed }: Props) {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <Pressable
        accessibilityRole="button" accessibilityLabel={t('name.change')} hitSlop={4} onPress={() => setIsOpen(true)}
        style={({ pressed }) => [styles.pencil, pressed && styles.pressed]}
      >
        <Icon name="pencil" color={colors.ink} />
      </Pressable>
      {isOpen && <NameDialog run={run} onRenamed={onRenamed} onClose={() => setIsOpen(false)} />}
    </>
  );
}

const styles = StyleSheet.create({
  pencil: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.lineStrong },
  pressed: { borderColor: colors.ink },
  input: {
    minHeight: 56, paddingHorizontal: space[4], paddingVertical: space[3], borderWidth: 2, borderColor: colors.focus,
    backgroundColor: colors.surface, color: colors.ink, fontFamily: fonts.sans, fontSize: 16,
  },
});
