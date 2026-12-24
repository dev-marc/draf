import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { STORAGE_UNAVAILABLE } from './core/controller';
import './i18n';
import { onAppActive } from './platform/appState';
import { cleanUpBackups } from './platform/backupFiles';
import { locationSource } from './platform/locationSource';
import { prepareRecording, type Readiness } from './platform/permissions';
import { controller, store } from './platform/recorder';
import { cleanUpShares } from './platform/share';
import { ActivityList } from './ui/ActivityList';
import { BackupReminder } from './ui/BackupReminder';
import { BackupScreen } from './ui/BackupScreen';
import { Button } from './ui/Button';
import { formatTime } from './ui/format';
import { Notice } from './ui/Notice';
import { RecordingView } from './ui/RecordingView';
import { StopDialog } from './ui/StopDialog';
import { Wordmark } from './ui/Text';
import { colors } from './ui/tokens';
import { useRecorder } from './ui/useRecorder';

// Once per process: a backup may still be running when Android creates the screen again.
cleanUpBackups();

function Screen() {
  const { t, i18n } = useTranslation();
  const insets = useSafeAreaInsets();
  const { view, now } = useRecorder();
  const { state } = view;
  const [busy, setBusy] = useState(false);
  const [readiness, setReadiness] = useState<Readiness>('ready');
  const [failed, setFailed] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [inBackup, setInBackup] = useState(false);
  const isIdle = state.phase === 'idle';
  const showsList = isIdle && !inBackup;
  const runs = useMemo(() => (showsList ? store.listFinished() : []), [showsList]);

  useEffect(() => {
    void controller.recover();
    cleanUpShares();
    return onAppActive(() => locationSource.reviveIfNeeded());
  }, []);

  async function record(begin: () => Promise<void>) {
    setBusy(true);
    setFailed(false);
    setInBackup(false);
    try {
      const result = await prepareRecording();
      setReadiness(result);
      if (result === 'ready' || result === 'noNotifications') await begin();
    } catch (error) {
      // The controller reports a storage failure itself, through view.saveFailed.
      setFailed(!(error instanceof Error && error.message === STORAGE_UNAVAILABLE));
    } finally {
      setBusy(false);
    }
  }

  function stop() {
    setConfirming(false);
    setFailed(false);
    void controller.stop();
  }

  const interruptedAt = state.phase === 'idle' ? null : state.interruptedAt;
  const notices = (
    <>
      {state.phase !== 'idle' && interruptedAt !== null && (
        <Notice
          withSettings
          texts={[
            t('record.interrupted', {
              time: formatTime(interruptedAt, state.run.utcOffsetMin, i18n.language),
            }),
            t('record.batteryHint'),
          ]}
        />
      )}
      {view.saveFailed && <Notice error texts={[t('record.saveFailed')]} />}
      {(failed || readiness === 'servicesOff') && <Notice error texts={[t('record.startFailed')]} />}
      {readiness === 'locationDenied' && <Notice error withSettings texts={[t('permission.location')]} />}
      {readiness === 'noNotifications' && !isIdle && (
        <Notice withSettings texts={[t('permission.notifications')]} />
      )}
    </>
  );

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      {isIdle && inBackup ? (
        <BackupScreen onClose={() => setInBackup(false)} bottomInset={insets.bottom} />
      ) : isIdle ? (
        <ActivityList
          runs={runs}
          bottomInset={insets.bottom}
          header={
            <>
              <View style={styles.top}>
                <Wordmark />
                <Button title={t('backup.open')} disabled={busy} onPress={() => setInBackup(true)} />
              </View>
              <Button
                title={t('record.start')}
                kind="primary"
                large
                disabled={busy}
                onPress={() => void record(controller.start)}
              />
              {notices}
              {!busy && <BackupReminder onOpen={() => setInBackup(true)} />}
            </>
          }
        />
      ) : (
        <View style={[styles.screen, { paddingBottom: insets.bottom }]}>
          <RecordingView
            view={view}
            now={now}
            busy={busy}
            notices={notices}
            onPause={() => void controller.pause()}
            onResume={() => void record(controller.resume)}
            onStop={stop}
            onAccessibleStop={() => setConfirming(true)}
          />
        </View>
      )}
      <StopDialog
        visible={confirming && state.phase === 'paused'}
        onConfirm={stop}
        onCancel={() => setConfirming(false)}
      />
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider style={styles.screen}>
      <StatusBar style="light" />
      <Screen />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
