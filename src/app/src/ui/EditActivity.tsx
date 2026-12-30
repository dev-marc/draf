import { useState } from 'react';
import { KeyboardAvoidingView, Modal, ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { changesRun, editActivity, type Activity } from '../core/activity';
import type { ActivityType } from '../core/activityType';
import { hasLabel, MAX_LABELS, sortLabels } from '../core/labels';
import { cleanDescription, cleanName, defaultName, MAX_DESCRIPTION_LENGTH, MAX_NAME_LENGTH, nameOf } from '../core/runName';
import { cloud } from '../platform/cloud';
import { store } from '../platform/recorder';
import { Button, ButtonRow } from './Button';
import { GearPicker } from './GearPicker';
import { ImagesField, useImages } from './ImagesField';
import { Input } from './Input';
import { LabelPicker } from './LabelPicker';
import { labelFrom } from './labels';
import { Notice } from './Notice';
import { Muted, Page } from './Page';
import { Label } from './Text';
import { colors, space } from './tokens';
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

/** One view for everything that the runner can change. In front of the activity, which stays as it was. */
export function EditActivity({ activity, onEdited, onClose }: Props) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { run } = activity;
  const [type, setType] = useState(run.type);
  const [name, setName] = useState(() => nameOf(run));
  const [description, setDescription] = useState(run.description ?? '');
  const [gear, setGear] = useState(run.gear);
  const [known] = useState(loadLabels);
  const [labels, setLabels] = useState(run.labels);
  /** Typed in this view. Saved together with the rest. */
  const [made, setMade] = useState<string[]>([]);
  const [typing, setTyping] = useState<string | null>(null);
  // A hidden one that the activity has can be turned off, and on again as long as the view is open.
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
    <Modal visible transparent statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      {/* The footer already leaves room for the navigation bar, which the keyboard covers. */}
      <KeyboardAvoidingView
        behavior="padding" keyboardVerticalOffset={-insets.bottom} accessibilityViewIsModal style={[styles.view, { paddingTop: insets.top }]}
      >
        <ScrollView style={styles.scroll} contentContainerStyle={styles.fields} keyboardShouldPersistTaps="handled">
          <Page title={t('edit.title')}>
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
            <GearPicker gear={gear} onChoose={setGear} />
            <LabelPicker
              labels={offered} chosen={labels} typing={typing} onTyping={setTyping} onAdd={addLabel}
              onToggle={(label) => setLabels((now) => (now.includes(label) ? now.filter((other) => other !== label) : sortLabels([...now, label])))}
            />
            <ImagesField edited={edited} />
          </Page>
        </ScrollView>
        <View style={[styles.footer, { paddingBottom: space[4] + insets.bottom }]}>
          {failed && <Notice error texts={[t('edit.failed')]} />}
          <ButtonRow>
            <View style={styles.half}><Button title={t('edit.cancel')} shared onPress={onClose} /></View>
            <View style={styles.half}><Button title={t('edit.save')} kind="primary" shared disabled={edited.isAdding} onPress={save} /></View>
          </ButtonRow>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  view: { flex: 1, backgroundColor: colors.bg },
  scroll: { flex: 1 },
  fields: { gap: space[4], padding: space[4], paddingBottom: space[8] },
  footer: { gap: space[3], paddingTop: space[3], paddingHorizontal: space[4], borderTopWidth: 1, borderTopColor: colors.line },
  /** Below each other with large text. */
  half: { flexGrow: 1, minWidth: '48%' },
  field: { gap: space[2] },
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' },
  // Scrolls itself when the text is longer.
  description: { minHeight: 96, maxHeight: 160, textAlignVertical: 'top' },
});
