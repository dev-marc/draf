import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { BackHandler, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { useTranslation } from 'react-i18next';
import { openActivity, type Activity } from '../core/activity';
import { rulesOf, type ActivityType } from '../core/activityType';
import { paceSPerKm, type Analysis } from '../core/analysis/analyze';
import { toChartRows } from '../core/analysis/chart';
import { gpxFileName, writeGpx } from '../core/gpx';
import type { ActiveShare } from '../core/ports';
import { nameOf } from '../core/runName';
import type { RunSummary } from '../core/types';
import { store } from '../platform/recorder';
import { shareGpx } from '../platform/share';
import { sharer } from '../platform/sharing';
import { RenameButton } from './ActivityName';
import { ActivityTypeCard } from './ActivityTypeCard';
import { Button } from './Button';
import { ElevationChart, PaceChart, SpeedChart } from './Chart';
import { DeleteActivity } from './DeleteActivity';
import { formatDay, formatDuration, formatKm, formatMetres, formatSeconds, formatTime } from './format';
import { mapSetting } from './mapSetting';
import { Notice } from './Notice';
import { Card, Muted, Page } from './Page';
import { useRate } from './rate';
import { RouteCard } from './RouteCard';
import { ShareCard } from './ShareCard';
import { LinkReady } from './ShareLink';
import { ShareScreen } from './ShareScreen';
import { SplitsCard } from './SplitsCard';
import { Stat } from './Stat';
import { Body, Label } from './Text';
import { space } from './tokens';

function Stats({ run, analysis }: { run: RunSummary; analysis: Analysis | null }) {
  const { t, i18n } = useTranslation();
  const rate = useRate(run.type);
  const total = <Stat label={t('activity.totalTime')} value={formatDuration(run.elapsedMs)} />;
  if (run.pointCount === 0) return total;

  const metres = (label: string, value: number) => (
    <Stat label={label} value={formatMetres(value, i18n.language)} unit={t('activity.metres')} />
  );
  const { elevationGainM: gain = null, elevationLossM: loss = null } = analysis ?? {};
  return (
    <>
      <Stat main label={t('record.distance')} value={t('record.km', { value: formatKm(run.distanceM, i18n.language) })} />
      {analysis && (
        <View style={styles.row}>
          <Stat label={t('activity.movingTime')} value={formatSeconds(analysis.movingS)} />
          {/* From the stored figures, as in the list. The one of the analysis can differ by a second, because it is not rounded first. */}
          <Stat label={rate.moving} {...rate.figure(paceSPerKm(analysis.movingS, run.distanceM))} />
        </View>
      )}
      <View style={styles.row}>
        {total}
        {analysis && <Stat label={rate.average} {...rate.figure(paceSPerKm(run.elapsedMs / 1000, run.distanceM))} />}
      </View>
      {gain !== null && loss !== null && (
        <View style={styles.row}>
          {metres(t('activity.gain'), gain)}
          {metres(t('activity.loss'), loss)}
        </View>
      )}
    </>
  );
}

type DetailsProps = { type: ActivityType; analysis: Analysis; showsMap: boolean; onChangeMap: (shows: boolean) => void };

function Details({ type, analysis, showsMap, onChangeMap }: DetailsProps) {
  const rows = useMemo(() => toChartRows(analysis.points), [analysis]);
  const { usesSpeed, paceM } = rulesOf(type);
  return (
    <>
      <RouteCard points={analysis.points} showsMap={showsMap} onChangeMap={onChangeMap} />
      {usesSpeed ? <SpeedChart rows={rows} /> : <PaceChart rows={rows} paceM={paceM} />}
      {analysis.elevationGainM !== null && <ElevationChart rows={rows} />}
      <SplitsCard type={type} splits={analysis.splits} />
    </>
  );
}

function Download({ run }: { run: RunSummary }) {
  const { t } = useTranslation();
  const [sharing, setSharing] = useState(false);
  const [failed, setFailed] = useState(false);

  async function share() {
    setSharing(true);
    setFailed(false);
    try {
      const data = store.loadRun(run.id);
      if (!data) throw new Error('run_not_found');
      await shareGpx(
        gpxFileName(run.startedAt, run.utcOffsetMin),
        writeGpx(data, nameOf(run)),
        t('activity.download'),
      );
    } catch {
      setFailed(true);
    } finally {
      setSharing(false);
    }
  }

  if (run.pointCount === 0) return <Button title={t('activity.noPoints')} disabled />;
  return (
    <>
      <Button title={t('activity.download')} disabled={sharing} onPress={() => void share()} />
      {failed && <Notice error texts={[t('activity.shareFailed')]} />}
    </>
  );
}

/** Draws again when something about shared runs changed. */
function useActiveShare(runId: string): ActiveShare | null {
  useSyncExternalStore(sharer.subscribe, sharer.changes);
  try {
    return store.activeShare(runId, Date.now());
  } catch {
    return null;
  }
}

function load(run: RunSummary): Activity {
  try {
    const activity = openActivity(store, run.id);
    if (activity) return activity;
  } catch {
    // Shown as a failed analysis: the figures from the list are still there.
  }
  return { run, analysis: null, failed: true };
}

export function ActivityScreen({ run, onClose, bottomInset }: { run: RunSummary; onClose: () => void; bottomInset: number }) {
  const { t, i18n } = useTranslation();
  const [activity, setActivity] = useState<Activity | null>(null);
  const scroll = useRef<ScrollViewInstance>(null);
  const share = useActiveShare(run.id);
  const [sharing, setSharing] = useState(false);
  /** Starts at the setting, does not change it, and stays when the share screen was open. */
  const [showsMap, setShowsMap] = useState(mapSetting);
  /** The name and the type can change here. */
  const [name, setName] = useState(run.name);
  /** A link was made during this visit, and its window is still open. */
  const [isReady, setIsReady] = useState(false);
  const closeReady = () => setIsReady(false);
  const closeShare = useCallback(() => setSharing(false), []);
  const onShared = useCallback(() => {
    setIsReady(true);
    setSharing(false);
  }, []);

  useEffect(() => {
    // After the first drawing, so that the page opens at once.
    const timer = setTimeout(() => setActivity(load(run)), 0);
    return () => clearTimeout(timer);
  }, [run]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => subscription.remove();
  }, [onClose]);

  const shown = { ...(activity?.run ?? run), name };
  const analysis = activity?.analysis;

  function openShare(): void {
    sharer.forgetFailure(run.id);
    setSharing(true);
  }

  if (sharing && analysis) {
    return (
      <ShareScreen
        run={shown} analysis={analysis} share={share} onClose={closeShare} onShared={onShared} bottomInset={bottomInset}
      />
    );
  }
  return (
    <ScrollView ref={scroll} contentContainerStyle={[styles.content, { paddingBottom: space[8] + bottomInset }]}>
      <Page title={nameOf(shown)} action={<RenameButton run={shown} onRenamed={setName} />}>
        <View>
          <Label>{formatDay(run.startedAt, run.utcOffsetMin, i18n.language)}</Label>
          <Muted>{formatTime(run.startedAt, run.utcOffsetMin, i18n.language)}</Muted>
        </View>
        <ActivityTypeCard id={run.id} type={shown.type} onChanged={setActivity} />
        <Card>
          <View style={styles.stats}>
            <Stats run={shown} analysis={analysis ?? null} />
          </View>
          {run.pointCount === 0 && <Body>{t('activity.noPointsText')}</Body>}
        </Card>
        {activity?.failed && <Notice error texts={[t('activity.failed')]} />}
        {analysis && <Details type={shown.type} analysis={analysis} showsMap={showsMap} onChangeMap={setShowsMap} />}
        {share && (
          <>
            <ShareCard key={share.id} runId={run.id} share={share} />
            {isReady && <LinkReady share={share} onClose={closeReady} />}
          </>
        )}
        {analysis && (
          <>
            {!share && sharer.hasFailed(run.id) && <Notice error texts={[t('share.failed')]} />}
            <Button
              title={t(sharer.isSharing(run.id) ? 'share.creating' : 'share.open')}
              // The card of the link has the main button.
              kind={share ? undefined : 'primary'}
              disabled={sharer.isSharing(run.id)}
              onPress={openShare}
            />
          </>
        )}
        <Download run={shown} />
        <DeleteActivity id={run.id} onDeleted={onClose} onFailureShown={() => scroll.current?.scrollToEnd()} />
      </Page>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space[4], gap: space[6] },
  stats: { gap: 20 },
  // A long name can take two lines: the figures stay on one line.
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: space[4] },
});
