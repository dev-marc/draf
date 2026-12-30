import { useCallback, useEffect, useMemo, useState } from 'react';
import { BackHandler, ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { openActivity, type Activity } from '../core/activity';
import { rulesOf, type ActivityType } from '../core/activityType';
import { NO_POINTS, paceSPerKm, type Analysis } from '../core/analysis/analyze';
import { toChartRows } from '../core/analysis/chart';
import { nameOf } from '../core/runName';
import type { Gear } from '../core/gear';
import type { RunSummary } from '../core/types';
import { store } from '../platform/recorder';
import { ActivityBar } from './ActivityBar';
import { ElevationChart, PaceChart, SpeedChart } from './Chart';
import { formatDay, formatDuration, formatKm, formatMetres, formatSeconds, formatTime } from './format';
import { useGearName } from './gear';
import { GearIcon, TypeIcon } from './Icon';
import { ImageScreen } from './ImageScreen';
import { LabelTags } from './LabelTags';
import { mapSetting } from './mapSetting';
import { Notice } from './Notice';
import { Card, Muted, Page } from './Page';
import { useRate } from './rate';
import { RouteCard } from './RouteCard';
import { SplitsCard } from './SplitsCard';
import { Stat } from './Stat';
import { Body } from './Text';
import { colors, space } from './tokens';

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

type DetailsProps = { type: ActivityType; analysis: Analysis; images: string[]; showsMap: boolean; onShowOnce: () => void; onMapSettings: () => void };

function Details({ type, analysis, images, ...map }: DetailsProps) {
  const rows = useMemo(() => toChartRows(analysis.points), [analysis]);
  const { usesSpeed, paceM } = rulesOf(type);
  return (
    <>
      <RouteCard points={analysis.points} images={images} {...map} />
      {usesSpeed ? <SpeedChart rows={rows} /> : <PaceChart rows={rows} paceM={paceM} />}
      {analysis.elevationGainM !== null && <ElevationChart rows={rows} />}
      <SplitsCard type={type} splits={analysis.splits} />
    </>
  );
}

function GearOf({ gear }: { gear: Gear }) {
  const { t } = useTranslation();
  const name = useGearName()(gear);
  return (
    <View style={styles.gear} accessible accessibilityLabel={t('gear.label', { name })}>
      <GearIcon kind={gear.kind} color={colors.limeText} />
      <Body style={styles.gearName}>{name}</Body>
    </View>
  );
}

function imagesOf({ id }: RunSummary): string[] {
  try {
    return store.imagesOf(id);
  } catch {
    return [];
  }
}

function load(run: RunSummary): Activity {
  try {
    const activity = openActivity(store, run.id);
    if (activity) return activity;
  } catch {
    // Shown as a failed analysis: the figures from the list are still there.
  }
  return { run, analysis: null, failed: true, images: imagesOf(run) };
}

type Props = {
  run: RunSummary;
  onClose: () => void;
  /** Opens the settings. With the activity as it is now, to come back to. */
  onMapSettings: (run: RunSummary) => void;
  bottomInset: number;
};

export function ActivityScreen({ run, onClose, onMapSettings, bottomInset }: Props) {
  const { t, i18n } = useTranslation();
  const [activity, setActivity] = useState<Activity | null>(null);
  const [sharing, setSharing] = useState(false);
  /** Does not change the setting, and stays when the image view was open. */
  const [showsMap, setShowsMap] = useState(mapSetting);
  const closeShare = useCallback(() => setSharing(false), []);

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

  const [firstImages] = useState(() => imagesOf(run));
  const current: Activity = activity ?? { run, analysis: null, failed: false, images: firstImages };
  const { run: shown, analysis, images } = current;
  // Without GPS points there is still an image to share.
  const shareable = analysis ?? (run.pointCount === 0 && images.length > 0 ? NO_POINTS : null);
  const onShowOnce = () => setShowsMap(true);
  const onSettings = () => onMapSettings(shown);

  if (sharing && shareable) return <ImageScreen run={shown} analysis={shareable} images={images} onClose={closeShare} bottomInset={bottomInset} />;
  return (
    <ScrollView contentContainerStyle={[styles.content, { paddingBottom: space[8] + bottomInset }]}>
      <ActivityBar activity={current} canShare={shareable !== null} onEdited={setActivity} onShare={() => setSharing(true)} onDeleted={onClose} />
      <Page
        title={nameOf(shown)}
        icon={
          <View style={styles.icon} accessible accessibilityRole="image" accessibilityLabel={t(`type.${shown.type}`)}>
            <TypeIcon type={shown.type} color={colors.limeText} size={32} />
          </View>
        }
      >
        <View style={styles.about}>
          <Muted small>
            {`${formatDay(run.startedAt, run.utcOffsetMin, i18n.language)}, ${formatTime(run.startedAt, run.utcOffsetMin, i18n.language)}`}
          </Muted>
          {shown.gear && <GearOf gear={shown.gear} />}
          <LabelTags labels={shown.labels} />
          {shown.description !== null && <Body>{shown.description}</Body>}
        </View>
        <Card>
          <View style={styles.stats}>
            <Stats run={shown} analysis={analysis} />
          </View>
          {run.pointCount === 0 && <Body>{t('activity.noPointsText')}</Body>}
        </Card>
        {activity?.failed && <Notice error texts={[t('activity.failed')]} />}
        {analysis ? (
          <Details type={shown.type} analysis={analysis} images={images} showsMap={showsMap} onShowOnce={onShowOnce} onMapSettings={onSettings} />
        ) : images.length > 0 && activity && (
          <RouteCard points={NO_POINTS.points} images={images} showsMap={showsMap} onShowOnce={onShowOnce} onMapSettings={onSettings} />
        )}
      </Page>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space[4], gap: space[6] },
  /** Beside the first line of a long name. */
  icon: { alignSelf: 'flex-start', marginTop: space[2] },
  // Belongs to the title.
  about: { gap: space[2], marginTop: -space[3] },
  gear: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  gearName: { flexShrink: 1, fontWeight: '800', fontSize: 14, lineHeight: 20 },
  stats: { gap: 20 },
  // A long name can take two lines: the figures stay on one line.
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: space[4] },
});
