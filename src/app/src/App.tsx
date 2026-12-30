import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { analyzeNext } from './core/activity';
import type { Place } from './core/analysis/geo';
import { FIRST_TYPE, type ActivityType } from './core/activityType';
import { STORAGE_UNAVAILABLE } from './core/controller';
import type { Gear } from './core/gear';
import type { Subject } from './core/statistics';
import type { RunSummary } from './core/types';
import './i18n';
import { onAppActive } from './platform/appState';
import { cleanUpBackups, inTurn } from './platform/backupFiles';
import { startLanguage } from './platform/language';
import { cleanUpImages } from './platform/images';
import { locationSource } from './platform/locationSource';
import { prepareRecording, type Readiness } from './platform/permissions';
import { controller, store } from './platform/recorder';
import { cloud } from './platform/cloud';
import { cleanUpShares } from './platform/share';
import { discardLeftovers } from './platform/stravaFiles';
import { ActivityList } from './ui/ActivityList';
import { ActivityScreen } from './ui/ActivityScreen';
import { BackupScreen } from './ui/BackupScreen';
import { formatTime } from './ui/format';
import { GearScreen } from './ui/GearScreen';
import { forgetMapNext } from './ui/mapSetting';
import { Notice } from './ui/Notice';
import { Onboarding } from './ui/Onboarding';
import { CloudScreen } from './ui/CloudScreen';
import { LabelsScreen } from './ui/LabelsScreen';
import { ReadyView, RecordingView } from './ui/RecordingView';
import { Reminder } from './ui/Reminder';
import { SettingsScreen } from './ui/SettingsScreen';
import { StatisticsMenu } from './ui/StatisticsMenu';
import { firstView, StatisticsDetail, type DetailView } from './ui/StatisticsDetail';
import { LabelTotalsScreen, TypeTotalsScreen } from './ui/StatisticsLists';
import { StopDialog } from './ui/StopDialog';
import { StravaScreen } from './ui/StravaScreen';
import { colors } from './ui/tokens';
import { TopBar } from './ui/TopBar';
import { useRecorder } from './ui/useRecorder';

// Once per process: a backup may still be running when Android creates the screen again.
cleanUpBackups();
cleanUpImages(store);
void inTurn(discardLeftovers).catch(() => {});
startLanguage();

/** The pages of the statistics that need the activities. */
const WITH_RUNS = ['distance', 'labelTotals', 'detail'];
const listWith = ({ of }: Subject) => (of === 'type' ? 'distance' : of === 'gear' ? 'gear' : 'labelTotals');

/** Where the runner is, apart from the activities. A reminder opens its page directly. `ready` is after Go and before Start. */
type OpenPage =
  | 'ready' | 'statistics' | 'distance' | 'gear' | 'labelTotals' | 'detail' | 'settings' | 'labels' | 'gearSettings' | 'exportFromSettings' | 'exportFromList' | 'exportFromStrava' | 'strava' | 'cloudFromSettings' | 'cloudFromList' | null;

function finishedRun(id: string): RunSummary | null {
  try {
    return store.listFinished().find((run) => run.id === id) ?? null;
  } catch {
    // The list shows instead, as after a start of the app.
    return null;
  }
}

function lastType(): ActivityType {
  try {
    return store.lastType();
  } catch {
    return FIRST_TYPE;
  }
}

/** What the runner used the last time for this type. */
function lastGear(type: ActivityType): Gear | null {
  try {
    return store.lastGear(type);
  } catch {
    return null;
  }
}

/** As it is now, after a visit to the settings. Null when it can no longer be chosen. */
function currentGear(gear: Gear | null): Gear | null {
  try {
    return gear && (store.listGear().find(({ id, isHidden }) => id === gear.id && !isHidden) ?? null);
  } catch {
    return gear;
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
  const [page, setPage] = useState<OpenPage>(null);
  const [onboarding, setOnboarding] = useState(() => store.needsOnboarding());
  const [opened, setOpened] = useState<RunSummary | null>(null);
  /** The recording that the runner stops. It opens once it is saved. */
  const [stopping, setStopping] = useState<string | null>(null);
  const close = useCallback(() => setOpened(null), []);
  const closePage = useCallback(() => setPage(null), []);
  const openStatistics = useCallback(() => setPage('statistics'), []);
  /** Where the link to the settings was: before Start, or in an activity of the list or the statistics. */
  const [settingsFrom, setSettingsFrom] = useState<OpenPage>(null);
  /** Before Start. Here, because it must survive a visit to the settings. */
  const [type, setType] = useState<ActivityType>(FIRST_TYPE);
  const [gear, setGear] = useState<Gear | null>(null);
  const [startPlace, setStartPlace] = useState<Place | null>(null);
  /** Goes up when a figure in the list changed. */
  const [analyzed, setAnalyzed] = useState(0);
  /** The reminder stays away until Draf is opened again. */
  const [dismissed, setDismissed] = useState(false);
  /** Of the statistics. */
  const [detail, setDetail] = useState<DetailView | null>(null);
  const openDetail = (subject: Subject) => {
    setDetail(firstView(subject));
    setPage('detail');
  };
  const isIdle = state.phase === 'idle';
  // While drawing, so that the list does not show in between.
  if (isIdle && stopping !== null) {
    setStopping(null);
    setOpened(finishedRun(stopping));
  }
  const hasList = isIdle && (!page || WITH_RUNS.includes(page)) && !onboarding;
  const showsList = hasList && !opened;
  const runs = useMemo(() => (hasList ? store.listFinished() : []), [hasList, opened, analyzed]);

  useEffect(() => {
    // After that, it is known whether a run is still going on.
    void controller.recover().then(cloud.refresh);
    cleanUpShares();
    return onAppActive(() => {
      void locationSource.reviveIfNeeded();
      cloud.refresh();
      setDismissed(false);
    });
  }, []);

  // One run at a time, so that the list keeps responding. Never during a recording.
  useEffect(() => {
    if (!showsList || busy) return;
    const timer = setTimeout(() => {
      try {
        if (analyzeNext(store)) setAnalyzed((n) => n + 1);
      } catch {
        // The storage fails: the old figures stay, and the next visit to the list tries again.
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [showsList, busy, analyzed]);

  async function record(begin: () => Promise<void> | void) {
    setBusy(true);
    setFailed(false);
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

  async function start(place: Place | null) {
    setStartPlace(place);
    await controller.start(type, gear);
    try {
      store.setLastType(type);
    } catch {
      // Only the next choice starts at another type.
    }
    setPage(null);
  }

  function chooseType(next: ActivityType) {
    if (next === type) return;
    setType(next);
    setGear(lastGear(next));
  }

  function openReady() {
    forgetMapNext();
    const last = lastType();
    setType(last);
    setGear(lastGear(last));
    setPage('ready');
  }

  function openMapSettings() {
    setSettingsFrom(page);
    setPage('settings');
  }

  /** It stays open behind the settings. */
  function leaveActivity(run: RunSummary) {
    setOpened(run);
    openMapSettings();
  }

  function leaveSettings() {
    // It can be changed in the settings. An open activity reads its gear again by itself.
    setGear(currentGear(gear));
    setPage(settingsFrom);
    setSettingsFrom(null);
  }

  /** From the result of a restore, wherever the settings were opened. */
  function toActivities() {
    forgetMapNext();
    setOpened(null);
    setSettingsFrom(null);
    setPage(null);
  }

  function leaveReady() {
    forgetMapNext();
    setFailed(false);
    setPage(null);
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
    if (state.phase !== 'idle') setStopping(state.run.id);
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
      {readiness === 'noNotifications' && (!isIdle || page === 'ready') && (
        <Notice withSettings texts={[t('permission.notifications')]} />
      )}
    </>
  );

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      {isIdle && onboarding ? (
        <Onboarding onClose={finishOnboarding} bottomInset={insets.bottom} />
      ) : isIdle && page === 'ready' ? (
        <View style={[styles.screen, { paddingBottom: insets.bottom }]}>
          <ReadyView
            view={view} busy={busy} notices={notices} type={type} onType={chooseType} gear={gear} onGear={setGear}
            onStart={(place) => void record(() => start(place))} onMapSettings={openMapSettings} onBack={leaveReady}
          />
        </View>
      ) : isIdle && page === 'settings' ? (
        <SettingsScreen
          onBack={leaveSettings}
          onLabels={() => setPage('labels')}
          onGear={() => setPage('gearSettings')}
          onCloud={() => setPage('cloudFromSettings')}
          onExport={() => setPage('exportFromSettings')}
          onStrava={() => setPage('strava')}
          bottomInset={insets.bottom}
        />
      ) : isIdle && page === 'strava' ? (
        <StravaScreen
          onBack={() => setPage('settings')}
          onExport={() => setPage('exportFromStrava')}
          onClose={toActivities}
          bottomInset={insets.bottom}
        />
      ) : isIdle && page === 'labels' ? (
        <LabelsScreen onBack={() => setPage('settings')} bottomInset={insets.bottom} />
      ) : isIdle && (page === 'cloudFromSettings' || page === 'cloudFromList') ? (
        <CloudScreen
          onBack={() => setPage(page === 'cloudFromSettings' ? 'settings' : null)}
          onClose={toActivities}
          bottomInset={insets.bottom}
        />
      ) : isIdle && (page === 'gear' || page === 'gearSettings') ? (
        <GearScreen
          place={page === 'gear' ? 'statistics' : 'settings'}
          onOpen={(id) => openDetail({ of: 'gear', id })}
          onBack={() => setPage(page === 'gear' ? 'statistics' : 'settings')}
          bottomInset={insets.bottom}
        />
      ) : isIdle && page === 'statistics' ? (
        <StatisticsMenu
          onDistance={() => setPage('distance')} onGear={() => setPage('gear')} onLabels={() => setPage('labelTotals')}
          onBack={closePage} bottomInset={insets.bottom}
        />
      ) : isIdle && page === 'distance' ? (
        <TypeTotalsScreen runs={runs} onOpen={(of) => openDetail({ of: 'type', type: of })} onBack={openStatistics} bottomInset={insets.bottom} />
      ) : isIdle && page === 'labelTotals' ? (
        <LabelTotalsScreen runs={runs} onOpen={(label) => openDetail({ of: 'label', label })} onBack={openStatistics} bottomInset={insets.bottom} />
      ) : isIdle && page === 'detail' && detail ? (
        <>
          {opened && <ActivityScreen run={opened} onClose={close} onMapSettings={leaveActivity} bottomInset={insets.bottom} />}
          <StatisticsDetail
            runs={runs}
            view={detail}
            onView={setDetail}
            hidden={opened !== null}
            onOpen={setOpened}
            onBack={() => setPage(listWith(detail.subject))}
            bottomInset={insets.bottom}
          />
        </>
      ) : isIdle && page ? (
        <BackupScreen
          onBack={() => setPage(page === 'exportFromSettings' ? 'settings' : page === 'exportFromStrava' ? 'strava' : null)}
          onClose={toActivities}
          bottomInset={insets.bottom}
        />
      ) : isIdle ? (
        <>
          {opened && <ActivityScreen run={opened} onClose={close} onMapSettings={leaveActivity} bottomInset={insets.bottom} />}
          <ActivityList
            runs={runs}
            hidden={opened !== null}
            onOpen={setOpened}
            bottomInset={insets.bottom}
            header={
              <>
                <TopBar
                  disabled={busy}
                  onGo={() => void record(openReady)}
                  onStatistics={openStatistics}
                  onSettings={() => setPage('settings')}
                />
                {notices}
                {!busy && !dismissed && (
                  <Reminder
                    onCloud={() => setPage('cloudFromList')}
                    onExport={() => setPage('exportFromList')}
                    onDismiss={() => setDismissed(true)}
                  />
                )}
              </>
            }
          />
        </>
      ) : (
        <View style={[styles.screen, { paddingBottom: insets.bottom }]}>
          <RecordingView
            view={view}
            startPlace={startPlace}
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
});
