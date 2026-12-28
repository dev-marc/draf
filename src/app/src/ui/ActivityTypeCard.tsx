import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { changeActivityType, type Activity } from '../core/activity';
import { ACTIVITY_TYPES, type ActivityType } from '../core/activityType';
import { cloud } from '../platform/cloud';
import { store } from '../platform/recorder';
import { Button } from './Button';
import { Dialog } from './Dialog';
import { TypeIcon } from './Icon';
import { Notice } from './Notice';
import { Muted } from './Page';
import { Body } from './Text';
import { colors, space } from './tokens';

type Props = { id: string; type: ActivityType; onChanged: (activity: Activity) => void };

function TypeDialog({ id, type, onChanged, onClose }: Props & { onClose: () => void }) {
  const { t } = useTranslation();
  const [chosen, setChosen] = useState(type);
  const [failed, setFailed] = useState(false);

  function save(): void {
    if (chosen !== type) {
      try {
        onChanged(changeActivityType(store, id, chosen, Date.now()));
      } catch {
        return setFailed(true);
      }
      cloud.refresh();
    }
    onClose();
  }

  return (
    <Dialog visible title={t('type.title')} onCancel={onClose}>
      {/* With large letters, the types do not all fit on a small phone. */}
      <ScrollView style={styles.options} accessibilityRole="radiogroup" accessibilityLabel={t('type.title')}>
        {ACTIVITY_TYPES.map((option, i) => {
          const isChosen = option === chosen;
          return (
            <Pressable
              key={option}
              accessibilityRole="radio"
              accessibilityLabel={t(`type.${option}`)}
              accessibilityState={{ checked: isChosen }}
              onPress={() => setChosen(option)}
              style={[styles.option, i > 0 && styles.line]}
            >
              <View style={[styles.dot, isChosen && styles.dotOn]} />
              <TypeIcon type={option} color={colors.ink} size={28} />
              <Body style={[styles.name, isChosen && styles.bold]}>{t(`type.${option}`)}</Body>
            </Pressable>
          );
        })}
      </ScrollView>
      <Muted small>{t('type.hint')}</Muted>
      {failed && <Notice error texts={[t('type.failed')]} />}
      <Button title={t('type.save')} kind="primary" onPress={save} />
      <Button title={t('type.cancel')} onPress={onClose} />
    </Dialog>
  );
}

/** The type of an activity, which can be changed here. */
export function ActivityTypeCard(props: Props) {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  return (
    <View style={styles.card}>
      <TypeIcon type={props.type} color={colors.limeText} size={28} />
      <Body style={[styles.name, styles.bold]}>{t(`type.${props.type}`)}</Body>
      <Button title={t('type.change')} onPress={() => setIsOpen(true)} />
      {isOpen && <TypeDialog {...props} onClose={() => setIsOpen(false)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space[2], paddingVertical: space[2], paddingLeft: space[4],
    paddingRight: space[2], backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line,
  },
  options: { flexGrow: 0, flexShrink: 1, borderWidth: 1, borderColor: colors.line },
  option: { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: 56, paddingHorizontal: space[4] },
  line: { borderTopWidth: 1, borderTopColor: colors.line },
  dot: { width: 20, height: 20, borderWidth: 2, borderColor: colors.lineStrong, borderRadius: 99 },
  dotOn: { borderWidth: 6, borderColor: colors.lime },
  name: { flexGrow: 1, flexShrink: 1 },
  bold: { fontWeight: '800' },
});
