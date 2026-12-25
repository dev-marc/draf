import { useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { useTranslation } from 'react-i18next';
import { openActivity, type Activity } from '../core/activity';
import { paceSPerKm, type Analysis } from '../core/analysis/analyze';
import { toChartRows } from '../core/analysis/chart';
import { gpxFileName, writeGpx } from '../core/gpx';
import type { RunSummary } from '../core/types';
import { store } from '../platform/recorder';
import { shareGpx } from '../platform/share';
import { Button } from './Button';
import { ElevationChart, PaceChart } from './Chart';
import { DeleteActivity } from './DeleteActivity';
import { DASH, formatDay, formatDuration, formatKm, formatMetres, formatPace, formatSeconds, formatShort, formatTime } from './format';
import { Notice } from './Notice';
import { Card, Muted, Page } from './Page';
import { RouteCard } from './RouteCard';
import { SplitsCard } from './SplitsCard';
import { Body, Display, Label } from './Text';
import { colors, space } from './tokens';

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

function Details({ analysis }: { analysis: Analysis }) {
  const rows = useMemo(() => toChartRows(analysis.points), [analysis]);
  return (
    <>
      <RouteCard points={analysis.points} />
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
  return (
    <ScrollView ref={scroll} contentContainerStyle={[styles.content, { paddingBottom: space[8] + bottomInset }]}>
      <Page title={t('activity.title')} back={onClose}>
        <View>
          <Label>{formatDay(run.startedAt, run.utcOffsetMin, i18n.language)}</Label>
          <Muted>{formatTime(run.startedAt, run.utcOffsetMin, i18n.language)}</Muted>
        </View>
        <Card>
          <View style={styles.stats}>
            <Stats run={shown} analysis={activity?.analysis ?? null} />
          </View>
          {run.pointCount === 0 && <Body>{t('activity.noPointsText')}</Body>}
        </Card>
        {activity?.failed && <Notice error texts={[t('activity.failed')]} />}
        {activity?.analysis && <Details analysis={activity.analysis} />}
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
