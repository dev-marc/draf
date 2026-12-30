import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { changesRun, editActivity, type Activity } from '../core/activity';
import type { ActivityType } from '../core/activityType';
import { hasLabel, MAX_LABELS, sortLabels } from '../core/labels';
import { cleanDescription, cleanName, defaultName, MAX_DESCRIPTION_LENGTH, MAX_NAME_LENGTH, nameOf } from '../core/runName';
import { cloud } from '../platform/cloud';
import { store } from '../platform/recorder';
import { Button } from './Button';
import { Dialog } from './Dialog';
import { GearPicker } from './GearPicker';
import { ImagesField, useImages } from './ImagesField';
import { Input } from './Input';
import { LabelPicker } from './LabelPicker';
import { labelFrom } from './labels';
import { Notice } from './Notice';
import { Muted } from './Page';
import { Label } from './Text';
import { space } from './tokens';
import { TypePicker } from './TypePicker';

/** What the runner can choose from, with the hidden ones apart. */
function loadLabels(): { shown: string[]; hidden: string[] } {
  try {
    const all = store.listLabels();
    return { shown: all.filter((info) => !info.isHidden).map((info) => info.label), hidden: all.filter((info) => info.isHidden).map((info) => info.label) };
  } catch {
    return { shown: [], hidden: [] };
  }
}

type Props = { activity: Activity; onEdited: (activity: Activity) => void; onClose: () => void };

/** One window for everything that the runner can change. */
export function EditActivity({ activity, onEdited, onClose }: Props) {
  const { t } = useTranslation();
  const { run } = activity;
  const [type, setType] = useState(run.type);
  const [name, setName] = useState(() => nameOf(run));
  const [description, setDescription] = useState(run.description ?? '');
  const [gear, setGear] = useState(run.gear);
  const [known] = useState(loadLabels);
  const [labels, setLabels] = useState(run.labels);
  /** Typed in this window. Saved together with the rest. */
  const [made, setMade] = useState<string[]>([]);
  const [typing, setTyping] = useState<string | null>(null);
  // A hidden one that the activity has can be turned off, and on again as long as the window is open.
  const offered = sortLabels([...new Set([...known.shown, ...run.labels, ...made])]);
  const edited = useImages(activity.images);
  const [failed, setFailed] = useState(false);
  const given = defaultName({ ...run, type });

  function chooseType(next: ActivityType): void {
    // The name from Draf follows the type.
    if (name === given) setName(defaultName({ ...run, type: next }));
    setType(next);
  }

  /** What was typed for a new label, added to the labels and to those that were made. */
  function withTyped(): { labels: string[]; made: string[] } {
    const label = typing === null || labels.length >= MAX_LABELS ? null : labelFrom(typing, [...offered, ...known.hidden]);
    if (label === null) return { labels, made };
    return {
      labels: hasLabel(labels, label) ? labels : sortLabels([...labels, label]),
      made: known.shown.includes(label) || made.includes(label) ? made : [...made, label],
    };
  }

  function addLabel(): void {
    const next = withTyped();
    setLabels(next.labels);
    setMade(next.made);
    setTyping(null);
  }

  function save(): void {
    // Also a label for which the runner did not press the button to add it.
    const typed = withTyped();
    const clean = cleanName(name);
    // The name from Draf is never stored.
    const edit = { type, name: clean === given ? null : clean, description: cleanDescription(description), labels: typed.labels, gear };
    const hasChanges = changesRun(run, edit, typed.made);
    if (hasChanges || edited.images.join() !== activity.images.join()) {
      try {
        onEdited(editActivity(store, activity, edit, Date.now(), typed.made, edited.images));
      } catch {
        return setFailed(true);
      }
      if (hasChanges) cloud.refresh();
    }
    edited.keep();
    onClose();
  }

  return (
    <Dialog visible isForm title={t('edit.title')} onCancel={onClose}>
      <TypePicker chosen={type} onChoose={chooseType} disabled={false} />
      {type !== run.type && <Muted small>{t('type.hint')}</Muted>}
      <GearPicker gear={gear} onChoose={setGear} />
      <View style={styles.field}>
        <Label importantForAccessibility="no">{t('edit.name')}</Label>
        {/* Empty gives the name from Draf back. */}
        <Input label={t('edit.name')} value={name} onChangeText={setName} placeholder={given} maxLength={MAX_NAME_LENGTH} returnKeyType="done" />
      </View>
      <LabelPicker
        labels={offered} chosen={labels} typing={typing} onTyping={setTyping} onAdd={addLabel}
        onToggle={(label) => setLabels((now) => (now.includes(label) ? now.filter((other) => other !== label) : sortLabels([...now, label])))}
      />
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
      <ImagesField edited={edited} />
      {failed && <Notice error texts={[t('edit.failed')]} />}
      <Button title={t('edit.save')} kind="primary" disabled={edited.isAdding} onPress={save} />
      <Button title={t('edit.cancel')} onPress={onClose} />
    </Dialog>
  );
}

const styles = StyleSheet.create({
  field: { gap: space[2] },
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' },
  // Scrolls itself when the text is longer.
  description: { minHeight: 96, maxHeight: 160, textAlignVertical: 'top' },
});
