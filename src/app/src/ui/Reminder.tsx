import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { shouldRemind } from '../core/backup';
import { store } from '../platform/recorder';
import { Button, ButtonRow } from './Button';
import { Body } from './Text';
import { colors, space } from './tokens';
import { useCloud } from './useCloud';

type Props = { onCloud: () => void; onExport: () => void; onDismiss: () => void };

/** On the start screen: at most one message about runs that are not safe yet. */
export function Reminder({ onCloud, onExport, onDismiss }: Props) {
  const { t } = useTranslation();
  const { state, waiting, isStuck, problem } = useCloud();
  const isOn = state === 'on' || state === 'locked';
  const { missing } = store.backupState();

  function card(text: string, action: string, onAction: () => void, isError: boolean) {
    return (
      <View style={[styles.card, isError && styles.error]}>
        <Body>{text}</Body>
        <ButtonRow>
          <Button shared title={action} kind="primary" onPress={onAction} />
          <Button shared title={t('backup.dismiss')} onPress={onDismiss} />
        </ButtonRow>
      </View>
    );
  }

  if (isOn && isStuck) {
    const text = waiting === 1 ? t('cloud.stuckOne') : t('cloud.stuck', { count: waiting });
    const isOffline = state === 'on' && (problem === null || problem === 'offline');
    return card(isOffline ? `${text} ${t('cloud.stuckHint')}` : text, t('cloud.view'), onCloud, true);
  }
  if (isOn || !shouldRemind(missing)) return null;
  return card(t('backup.missing', { count: missing }), t('backup.make'), onExport, false);
}

const styles = StyleSheet.create({
  card: { gap: space[3], padding: space[4], backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  error: { borderWidth: 2, borderColor: colors.danger },
});
