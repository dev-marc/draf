import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { BackHandler, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { useTranslation } from 'react-i18next';
import { openActivity, type Activity } from '../core/activity';
import { paceSPerKm, type Analysis } from '../core/analysis/analyze';
import { toChartRows } from '../core/analysis/chart';
import { gpxFileName, writeGpx } from '../core/gpx';
import type { ActiveShare } from '../core/ports';
import { hasLine } from '../core/sharing/trim';
import type { RunSummary } from '../core/types';
import { store } from '../platform/recorder';
import { shareGpx } from '../platform/share';
import { sharer } from '../platform/sharing';
import { Button } from './Button';
import { ElevationChart, PaceChart } from './Chart';
import { DeleteActivity } from './DeleteActivity';
import { Dialog } from './Dialog';
import { DASH, formatDay, formatDuration, formatKm, formatMetres, formatPace, formatSeconds, formatShort, formatTime } from './format';
import { Notice } from './Notice';
import { Card, Muted, Page } from './Page';
import { RouteCard } from './RouteCard';
import { ShareCard } from './ShareCard';
import { ShareScreen } from './ShareScreen';
import { SplitsCard } from './SplitsCard';
import { Body, Display, Label } from './Text';
import { colors, space } from './tokens';
import { useMapChoice, type MapChoice } from './useMapChoice';

type StatProps = { label: string; value: string; unit?: string; main?: boolean };

function Stat({ label, value, unit, main = false }: StatProps) {
  return (
    <View style={styles.stat} accessible accessibilityLabel={[label, value, unit].filter(Boolean).join(' ')}>
      <Label style={styles.muted}>{label}</Label>
      <View style={styles.value}>
        <Display size={main ? 48 : 28} color={main ? colors.limeText : undefined}>{value}</Display>
        {unit !== undefined && <Muted small>{unit}</Muted>}
      </View>
    </View>
  );
}

function Stats({ run, analysis }: { run: RunSummary; analysis: Analysis | null }) {
  const { t, i18n } = useTranslation();
  const time = <Stat label={t('activity.time')} value={formatDuration(run.elapsedMs)} />;
  if (run.pointCount === 0) return time;

  const pace = (label: string, value: number | null) => (
    <Stat label={label} value={formatPace(value)} unit={value === null ? undefined : t('activity.perKm')} />
  );
  const metres = (label: string, value: number | null) => (
    <Stat
      label={label}
      value={value === null ? DASH : formatMetres(value, i18n.language)}
      unit={value === null ? undefined : t('activity.metres')}
    />
  );
  return (
    <>
      <Stat main label={t('record.distance')} value={t('record.km', { value: formatKm(run.distanceM, i18n.language) })} />
      <View style={styles.row}>
        {time}
        {analysis && <Stat label={t('activity.movingTime')} value={formatSeconds(analysis.movingS)} />}
      </View>
      {analysis && (
        <>
          <View style={styles.row}>
            {pace(t('activity.pace'), paceSPerKm(run.elapsedMs / 1000, run.distanceM))}
            {pace(t('activity.movingPace'), analysis.movingPaceSPerKm)}
          </View>
          <View style={styles.row}>
            {metres(t('activity.gain'), analysis.elevationGainM)}
            {metres(t('activity.loss'), analysis.elevationLossM)}
          </View>
        </>
      )}
    </>
  );
}

function Details({ analysis, mapChoice }: { analysis: Analysis; mapChoice: MapChoice }) {
  const rows = useMemo(() => toChartRows(analysis.points), [analysis]);
  return (
    <>
      <RouteCard points={analysis.points} choice={mapChoice} />
      <PaceChart rows={rows} />
      <ElevationChart rows={rows} />
      <SplitsCard splits={analysis.splits} />
    </>
  );
}

function Download({ run }: { run: RunSummary }) {
  const { t, i18n } = useTranslation();
  const [sharing, setSharing] = useState(false);
  const [failed, setFailed] = useState(false);

  async function share() {
    setSharing(true);
    setFailed(false);
    try {
      const data = store.loadRun(run.id);
      if (!data) throw new Error('run_not_found');
      const date = formatShort(run.startedAt, run.utcOffsetMin, i18n.language);
      await shareGpx(
        gpxFileName(run.startedAt, run.utcOffsetMin),
        writeGpx(data, t('gpx.name', { date })),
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
  const mapChoice = useMapChoice();
  /** Sharing needs the map, and that needs permission. */
  const [asking, setAsking] = useState(false);
  const cancelShare = () => setAsking(false);
  /** The link is below everything else, so show it once after sharing. */
  const showsLink = useRef(false);
  const closeShare = useCallback(() => setSharing(false), []);
  const onShared = useCallback(() => {
    showsLink.current = true;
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

  const shown = activity?.run ?? run;
  const analysis = activity?.analysis;

  function openShare(): void {
    setAsking(false);
    sharer.forgetFailure(run.id);
    setSharing(true);
  }

  if (sharing && analysis) {
    return <ShareScreen run={shown} analysis={analysis} onClose={closeShare} onShared={onShared} bottomInset={bottomInset} />;
  }
  return (
    <ScrollView ref={scroll} contentContainerStyle={[styles.content, { paddingBottom: space[8] + bottomInset }]}>
      <Page title={t('activity.title')} back={onClose}>
        <View>
          <Label>{formatDay(run.startedAt, run.utcOffsetMin, i18n.language)}</Label>
          <Muted>{formatTime(run.startedAt, run.utcOffsetMin, i18n.language)}</Muted>
        </View>
        <Card>
          <View style={styles.stats}>
            <Stats run={shown} analysis={analysis ?? null} />
          </View>
          {run.pointCount === 0 && <Body>{t('activity.noPointsText')}</Body>}
        </Card>
        {activity?.failed && <Notice error texts={[t('activity.failed')]} />}
        {analysis && <Details analysis={analysis} mapChoice={mapChoice} />}
        {share ? (
          <View
            onLayout={() => {
              if (showsLink.current) scroll.current?.scrollToEnd();
              showsLink.current = false;
            }}
          >
            <ShareCard key={share.id} runId={run.id} share={share} />
          </View>
        ) : (
          analysis && (
            <>
              {sharer.hasFailed(run.id) && <Notice error texts={[t('share.failed')]} />}
              <Button
                title={t(sharer.isSharing(run.id) ? 'share.creating' : 'share.open')}
                kind="primary"
                disabled={sharer.isSharing(run.id)}
                // Without a line there is no map to ask for.
                onPress={() => (mapChoice.allowed || !hasLine(analysis.points) ? openShare() : setAsking(true))}
              />
              <Dialog visible={asking} title={t('share.mapTitle')} onCancel={cancelShare}>
                <Body>{t('share.mapText')}</Body>
                <Muted small>{t('route.privacy')}</Muted>
                <Button
                  title={t('route.show')}
                  kind="primary"
                  onPress={() => {
                    mapChoice.allow();
                    openShare();
                  }}
                />
                <Button title={t('share.cancel')} onPress={cancelShare} />
              </Dialog>
            </>
          )
        )}
        <Download run={run} />
        <DeleteActivity id={run.id} onDeleted={onClose} onFailureShown={() => scroll.current?.scrollToEnd()} />
      </Page>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space[4], gap: space[6] },
  stats: { gap: 20 },
  row: { flexDirection: 'row', gap: space[4] },
  stat: { flex: 1, gap: space[1] },
  value: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: space[1] },
  muted: { color: colors.inkMuted },
});
