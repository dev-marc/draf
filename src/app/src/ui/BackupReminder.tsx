import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { remindAfter, shouldRemind } from '../core/backup';
import { store } from '../platform/recorder';
import { Button } from './Button';
import { Body } from './Text';
import { colors, space } from './tokens';

export function BackupReminder({ onOpen }: { onOpen: () => void }) {
  const { t } = useTranslation();
  const [hidden, setHidden] = useState(false);
  const { missing, remindAfter: after } = store.backupState();
  if (hidden || !shouldRemind(missing, after, Date.now())) return null;

  function later() {
    setHidden(true);
    try {
      store.setRemindAfter(remindAfter(Date.now()));
    } catch {
      // Only back sooner than a week.
    }
  }

  return (
    <View style={styles.card}>
      <Body>{t('backup.missing', { count: missing })}</Body>
      <View style={styles.buttons}>
        <Button title={t('backup.make')} kind="primary" onPress={onOpen} />
        <Button title={t('backup.later')} onPress={later} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: space[3],
    padding: space[4],
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: space[3] },
});
