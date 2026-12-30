import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { BackHandler, StyleSheet, ToastAndroid, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { Activity } from '../core/activity';
import type { Analysis } from '../core/analysis/analyze';
import { projectRoute } from '../core/analysis/route';
import { cutAt, planTrim, snapEnd, splitPoints, timelineOf, TRIM_STEP_MS, trimActivity, type Timeline, type TrimPlan } from '../core/trimEnd';
import type { RunData, RunSummary } from '../core/types';
import { cloud } from '../platform/cloud';
import { store } from '../platform/recorder';
import { ActionPage } from './ActionPage';
import { Button, ButtonRow } from './Button';
import { lookAtBackups } from './DeleteActivity';
import { Dialog } from './Dialog';
import { EndSlider } from './EndSlider';
import { formatClock, formatDuration, formatKm, formatTime } from './format';
import { MapOff } from './MapOff';
import { Notice } from './Notice';
import { Card, Muted } from './Page';
import { MapFailed, RouteFrame, useMapProgress } from './RouteFrame';
import { ROUTE_SIZE, RouteLegend, RouteLine } from './RouteLine';
import { Stat } from './Stat';
import { Body } from './Text';
import { colors, space } from './tokens';

type Recording = { data: RunData; timeline: Timeline };

function load({ id }: RunSummary): Recording | null {
  try {
    const data = store.loadRun(id);
    return data && { data, timeline: timelineOf(data) };
  } catch {
    return null;
  }
}

type RouteProps = { analysis: Analysis; timeline: Timeline; /** The new end. */ at: number; showsMap: boolean; onShowOnce: () => void };

/** The whole route, with what will be deleted as a dotted line. */
function TrimmedRoute({ analysis, timeline, at, showsMap, onShowOnce }: RouteProps) {
  const { t } = useTranslation();
  const { points } = analysis;
  const { kept, gone } = useMemo(() => splitPoints(analysis, timeline, cutAt(timeline, at)), [analysis, timeline, at]);
  const route = useMemo(() => projectRoute(kept, ROUTE_SIZE, undefined, points), [kept, points]);
  const rest = useMemo(() => projectRoute(gone, ROUTE_SIZE, undefined, points)?.lines ?? [], [gone, points]);
  const map = useMapProgress(showsMap && route !== null);
  const isMoved = at < timeline.totalMs;
  return (
    <Card>
      {route ? (
        <>
          <RouteFrame map={map} points={kept} gone={gone} area={points} mapLabel={t('route.mapAlt')}>
            <RouteLine route={route} gone={rest} label={t('route.alt')} />
          </RouteFrame>
          <RouteLegend finish={t(isMoved ? 'trim.newEnd' : 'trim.end')} gone={isMoved ? t('trim.gone') : undefined} />
          {!showsMap && <MapOff onShowOnce={onShowOnce} />}
          {map.status === 'loading' && <Muted small>{t('route.loading')}</Muted>}
          {map.status === 'failed' && <MapFailed onRetry={map.retry} />}
        </>
      ) : <Muted>{t('route.none')}</Muted>}
    </Card>
  );
}

type Props = {
  activity: Activity;
  analysis: Analysis;
  showsMap: boolean;
  onShowOnce: () => void;
  onClose: () => void;
  onTrimmed: (activity: Activity) => void;
  bottomInset: number;
};

/** Lets the runner choose where the activity really ended, and deletes the rest after a confirmation. */
export function TrimScreen({ activity, analysis, showsMap, onShowOnce, onClose, onTrimmed, bottomInset }: Props) {
  const { t, i18n } = useTranslation();
  const { run } = activity;
  const [recording] = useState(() => load(run));
  const [at, setAt] = useState(recording?.timeline.totalMs ?? 0);
  /** Of the end on the screen. Null while the finger moves, and at the end of the recording. */
  const [plan, setPlan] = useState<TrimPlan | null>(null);
  const [backups, setBackups] = useState<ReturnType<typeof lookAtBackups>>(null);
  const [failed, setFailed] = useState(recording === null);
  /** Drawing a long route takes longer than moving a finger. */
  const drawnAt = useDeferredValue(at);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => subscription.remove();
  }, [onClose]);

  if (!recording) {
    return (
      <ActionPage title={t('trim.title')} action={t('trim.action')} icon="scissors" disabled onAction={() => {}} bottomInset={bottomInset}>
        <Notice error texts={[t('trim.failed')]} />
      </ActionPage>
    );
  }
  const { data, timeline } = recording;
  const { totalMs, minMs } = timeline;
  const isMoved = at < totalMs;
  const { endedAt } = cutAt(timeline, at);

  function slide(value: number): void {
    setAt(snapEnd(timeline, value * totalMs));
    setPlan(null);
    setFailed(false);
  }

  function choose(ms: number): void {
    const next = snapEnd(timeline, ms);
    setAt(next);
    setFailed(false);
    try {
      setPlan(next < totalMs ? planTrim(data, timeline, next) : null);
    } catch {
      setPlan(null);
      setFailed(true);
    }
  }

  function ask(): void {
    const found = lookAtBackups(run.id);
    setBackups(found);
    setFailed(found === null);
  }

  function trim(): void {
    if (!plan) return;
    let trimmed: Activity;
    try {
      trimmed = trimActivity(store, activity, plan, Date.now());
    } catch {
      setBackups(null);
      return setFailed(true);
    }
    cloud.refresh();
    ToastAndroid.show(t('trim.done'), ToastAndroid.SHORT);
    onTrimmed(trimmed);
  }

  // While the finger moves, this is close. After that it is what will be stored.
  const distanceM = !isMoved ? run.distanceM : plan?.analysis.distanceM ?? splitPoints(analysis, timeline, cutAt(timeline, at)).kept.at(-1)?.distanceM ?? 0;
  const km = (metres: number) => t('record.km', { value: formatKm(metres, i18n.language) });
  const loss = {
    time: formatDuration(totalMs - at),
    // From the rounded figures, so that the sum on the screen is right.
    distance: km(Math.max(0, Math.round(run.distanceM / 10) - Math.round(distanceM / 10)) * 10),
  };
  const clock = formatClock(endedAt, run.utcOffsetMin, i18n.language);
  const time = (ms: number) => formatTime(cutAt(timeline, ms).endedAt, run.utcOffsetMin, i18n.language);

  return (
    <ActionPage title={t('trim.title')} action={t('trim.action')} icon="scissors" disabled={!plan} onAction={ask} bottomInset={bottomInset}>
      <View style={styles.content}>
        {failed && <Notice error texts={[t('trim.failed')]} />}
        <TrimmedRoute analysis={analysis} timeline={timeline} at={drawnAt} showsMap={showsMap} onShowOnce={onShowOnce} />
        <View>
          <EndSlider
            label={t('trim.newEnd')} text={clock} value={totalMs > 0 ? at / totalMs : 1}
            onSlide={slide} onRelease={(value) => choose(value * totalMs)} onStep={(direction) => choose(at + direction * TRIM_STEP_MS)}
          />
          <View style={styles.ends} importantForAccessibility="no-hide-descendants">
            <Muted small>{formatTime(run.startedAt, run.utcOffsetMin, i18n.language)}</Muted>
            <Muted small>{time(totalMs)}</Muted>
          </View>
        </View>
        <ButtonRow>
          <Button title={t('trim.earlier')} shared disabled={at <= minMs} onPress={() => choose(at - TRIM_STEP_MS)} />
          <Button title={t('trim.later')} shared disabled={!isMoved} onPress={() => choose(at + TRIM_STEP_MS)} />
        </ButtonRow>
        <View style={styles.figures}>
          <Stat wraps label={t(isMoved ? 'trim.newEnd' : 'trim.end')} value={clock} />
          <Stat wraps label={t('activity.totalTime')} value={formatDuration(at)} />
          <Stat wraps label={t('record.distance')} value={formatKm(distanceM, i18n.language)} unit={t('record.km', { value: '' }).trim()} />
        </View>
        {isMoved ? <Body style={styles.loss}>{t('trim.loss', loss)}</Body> : <Muted small>{t('trim.hint')}</Muted>}
      </View>
      {plan && backups && (
        <Dialog visible isForm title={t('trim.confirmTitle')} onCancel={() => setBackups(null)}>
          <Body>{t('trim.confirm', loss)}</Body>
          {backups.isInCloud && <Body>{t('trim.cloud')}</Body>}
          {backups.backedUp && <Body>{t('trim.export')}</Body>}
          <Button title={t('trim.action')} kind="primary" onPress={trim} />
          <Button title={t('trim.cancel')} onPress={() => setBackups(null)} />
        </Dialog>
      )}
    </ActionPage>
  );
}

const styles = StyleSheet.create({
  content: { gap: space[4] },
  ends: { flexDirection: 'row', justifyContent: 'space-between' },
  // With large text, a figure goes to the next line.
  figures: { flexDirection: 'row', flexWrap: 'wrap', gap: space[3] },
  loss: { fontWeight: '800', fontSize: 14, lineHeight: 20, color: colors.danger },
});
