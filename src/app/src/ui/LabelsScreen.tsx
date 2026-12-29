import { useEffect, useState } from 'react';
import { BackHandler, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { LabelInfo } from '../core/labels';
import { cloud } from '../platform/cloud';
import { store } from '../platform/recorder';
import { Button } from './Button';
import { Dialog } from './Dialog';
import { Icon } from './Icon';
import { labelFrom, useLabelName } from './labels';
import { NewLabel } from './NewLabel';
import { Notice } from './Notice';
import { Muted, Page } from './Page';
import { SwitchTrack } from './Switch';
import { Body } from './Text';
import { colors, space } from './tokens';

/** Null when they cannot be read. */
function load(): LabelInfo[] | null {
  try {
    return store.listLabels();
  } catch {
    return null;
  }
}

type RowProps = { info: LabelInfo; onHide: (isHidden: boolean) => void; onDelete: () => void };

function Row({ info: { label, isHidden, count }, onHide, onDelete }: RowProps) {
  const { t } = useTranslation();
  const name = useLabelName()(label);
  const activities = count === 0 ? t('labels.countNone') : count === 1 ? t('labels.countOne') : t('labels.count', { count });
  const status = isHidden ? t('labels.countHidden', { activities }) : activities;
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="switch" accessibilityLabel={`${t('labels.show', { name })}, ${status}`} accessibilityState={{ checked: !isHidden }}
        onPress={() => onHide(!isHidden)} style={styles.show}
      >
        <View style={styles.text}>
          <Body style={[styles.name, isHidden && styles.hidden]}>{name}</Body>
          <Muted small>{status}</Muted>
        </View>
        <SwitchTrack on={!isHidden} />
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={t('labels.delete', { name })} onPress={onDelete} style={styles.delete}>
        <Icon name="trash" color={colors.ink} size={22} />
      </Pressable>
    </View>
  );
}

type Props = { onBack: () => void; bottomInset: number };

/** The only place where the runner hides and deletes labels. */
export function LabelsScreen({ onBack, bottomInset }: Props) {
  const { t } = useTranslation();
  const nameOf = useLabelName();
  const [labels, setLabels] = useState(load);
  const [typing, setTyping] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<LabelInfo | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack();
      return true;
    });
    return () => subscription.remove();
  }, [onBack]);

  function change(step: () => void): boolean {
    try {
      step();
    } catch {
      setFailed(true);
      return false;
    }
    setFailed(false);
    setLabels(load());
    return true;
  }

  function add(): void {
    const label = labelFrom(typing ?? '', (labels ?? []).map((info) => info.label));
    if (label !== null && change(() => store.addLabel(label))) setTyping(null);
  }

  function remove({ label }: LabelInfo): void {
    setDeleting(null);
    if (change(() => store.deleteLabel(label, Date.now()))) cloud.refresh();
  }

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.fill}>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: space[8] + bottomInset }]} keyboardShouldPersistTaps="handled">
        <Page title={t('labels.title')}>
          <Muted>{t('labels.intro')}</Muted>
          {(failed || labels === null) && <Notice error texts={[t(labels === null ? 'labels.readFailed' : 'settings.saveFailed')]} />}
          {labels !== null && labels.length > 0 && (
            <View style={styles.rows}>
              {labels.map((info) => (
                <Row
                  key={info.label} info={info} onDelete={() => setDeleting(info)}
                  onHide={(isHidden) => change(() => store.setLabelHidden(info.label, isHidden))}
                />
              ))}
            </View>
          )}
          {typing === null
            ? <Button title={t('labels.new')} onPress={() => setTyping('')} />
            : <NewLabel text={typing} onChange={setTyping} onAdd={add} />}
        </Page>
      </ScrollView>
      {deleting && (
        <Dialog visible title={t('labels.deleteTitle')} onCancel={() => setDeleting(null)}>
          <Body>
            {deleting.count === 0
              ? t('labels.deleteNone', { name: nameOf(deleting.label) })
              : t(deleting.count === 1 ? 'labels.deleteOne' : 'labels.deleteText', { name: nameOf(deleting.label), count: deleting.count })}
          </Body>
          <Button title={t('labels.deleteConfirm')} kind="primary" onPress={() => remove(deleting)} />
          <Button title={t('labels.cancel')} onPress={() => setDeleting(null)} />
        </Dialog>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { padding: space[4], gap: space[6] },
  rows: { gap: space[2] },
  row: {
    minHeight: 64, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line,
    paddingRight: space[2],
  },
  show: { flex: 1, minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: space[3], paddingLeft: space[4], paddingRight: space[3], paddingVertical: space[2] },
  text: { flex: 1 },
  name: { fontWeight: '800' },
  hidden: { color: colors.inkMuted },
  delete: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
});
