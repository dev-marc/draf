import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { analyzeNext } from './core/activity';
import { STORAGE_UNAVAILABLE } from './core/controller';
import type { RunSummary } from './core/types';
import './i18n';
import { onAppActive } from './platform/appState';
import { cleanUpBackups } from './platform/backupFiles';
import { locationSource } from './platform/locationSource';
import { prepareRecording, type Readiness } from './platform/permissions';
import { controller, store } from './platform/recorder';
import { cleanUpShares } from './platform/share';
import { sharer } from './platform/sharing';
import { ActivityList } from './ui/ActivityList';
import { ActivityScreen } from './ui/ActivityScreen';
import { BackupReminder } from './ui/BackupReminder';
import { BackupScreen } from './ui/BackupScreen';
import { Button } from './ui/Button';
import { formatTime } from './ui/format';
import { Notice } from './ui/Notice';
import { Onboarding } from './ui/Onboarding';
import { RecordingView } from './ui/RecordingView';
import { StopDialog } from './ui/StopDialog';
import { Wordmark } from './ui/Text';
import { colors } from './ui/tokens';
import { useRecorder } from './ui/useRecorder';

// Once per process: a backup may still be running when Android creates the screen again.
cleanUpBackups();

function sharedRuns(): ReadonlySet<string> {
  try {
    return new Set(store.sharedRuns(Date.now()));
  } catch {
    // Only the icons are missing.
    return new Set();
  }
}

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
  const [onboarding, setOnboarding] = useState(() => store.needsOnboarding());
  const [opened, setOpened] = useState<RunSummary | null>(null);
  const close = useCallback(() => setOpened(null), []);
  /** Goes up when a distance in the list changed. */
  const [analyzed, setAnalyzed] = useState(0);
  const isIdle = state.phase === 'idle';
  const hasList = isIdle && !inBackup && !onboarding;
  const showsList = hasList && !opened;
  const runs = useMemo(() => (hasList ? store.listFinished() : []), [hasList, opened, analyzed]);

  const shareChanges = useSyncExternalStore(sharer.subscribe, sharer.changes);
  const shared = useMemo(sharedRuns, [hasList, opened, shareChanges]);

  useEffect(() => {
    void controller.recover();
    cleanUpShares();
    sharer.refresh();
    return onAppActive(() => {
      void locationSource.reviveIfNeeded();
      sharer.refresh();
    });
  }, []);

  // One run at a time, so that the list keeps responding. Never during a recording.
  useEffect(() => {
    if (!showsList || busy) return;
    const timer = setTimeout(() => {
      try {
        if (analyzeNext(store)) setAnalyzed((n) => n + 1);
      } catch {
        // The storage fails: the live distances stay, and the next visit to the list tries again.
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [showsList, busy, analyzed]);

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

  function finishOnboarding() {
    setOnboarding(false);
    try {
      store.finishOnboarding();
    } catch {
      // Only shown again the next time the app starts.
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
      {isIdle && onboarding ? (
        <Onboarding onClose={finishOnboarding} bottomInset={insets.bottom} />
      ) : isIdle && inBackup ? (
        <BackupScreen onClose={() => setInBackup(false)} bottomInset={insets.bottom} />
      ) : isIdle ? (
        <>
          {opened && <ActivityScreen run={opened} onClose={close} bottomInset={insets.bottom} />}
          <ActivityList
            runs={runs}
            shared={shared}
            hidden={opened !== null}
            onOpen={setOpened}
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
        </>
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
