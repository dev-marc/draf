import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { BackHandler, ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { openActivity, type Activity } from '../core/activity';
import { rulesOf, type ActivityType } from '../core/activityType';
import { NO_POINTS, paceSPerKm, type Analysis } from '../core/analysis/analyze';
import { toChartRows } from '../core/analysis/chart';
import { nameOf } from '../core/runName';
import { MIN_KEPT_POINTS } from '../core/trimEnd';
import type { RunSummary } from '../core/types';
import { store } from '../platform/recorder';
import { ActivityBar } from './ActivityBar';
import { ElevationChart, PaceChart, SpeedChart } from './Chart';
import { formatDuration, formatKm, formatMediumDay, formatMetres, formatSeconds, formatTime } from './format';
import { useGearName } from './gear';
import { GearIcon, Icon, TypeIcon } from './Icon';
import { ImageScreen } from './ImageScreen';
import { useLabelName } from './labels';
import { LabelTags } from './LabelTags';
import { mapSetting } from './mapSetting';
import { Notice } from './Notice';
import { Card, Page } from './Page';
import { useRate } from './rate';
import { RouteCard } from './RouteCard';
import { SplitsCard } from './SplitsCard';
import { Stat } from './Stat';
import { Body } from './Text';
import { BLOCK_GAP, Tile, TileRow, Tiles, TileText } from './Tile';
import { colors, space } from './tokens';
import { TrimScreen } from './TrimScreen';

function Stats({ run, analysis }: { run: RunSummary; analysis: Analysis | null }) {
  const { t, i18n } = useTranslation();
  const rate = useRate(run.type);
  const total = <Stat label={t('activity.totalTime')} value={formatDuration(run.elapsedMs)} />;
  const distance = <Stat main label={t('record.distance')} value={t('record.km', { value: formatKm(run.distanceM, i18n.language) })} />;
  // Only an imported activity has a distance without points.
  if (run.pointCount === 0) return run.distanceM > 0 ? <>{distance}{total}</> : total;

  const metres = (label: string, value: number) => (
    <Stat label={label} value={formatMetres(value, i18n.language)} unit={t('activity.metres')} />
  );
  const { elevationGainM: gain = null, elevationLossM: loss = null } = analysis ?? {};
  return (
    <>
      {distance}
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

type DetailsProps = {
  type: ActivityType; analysis: Analysis; images: string[]; /** Below the map. */ children: ReactNode;
  showsMap: boolean; onShowOnce: () => void; onMapSettings: () => void;
};

function Details({ type, analysis, images, children, ...map }: DetailsProps) {
  const rows = useMemo(() => toChartRows(analysis.points), [analysis]);
  const { usesSpeed, paceM } = rulesOf(type);
  return (
    <>
      <RouteCard points={analysis.points} images={images} {...map} />
      {children}
      {usesSpeed ? <SpeedChart rows={rows} /> : <PaceChart rows={rows} paceM={paceM} />}
      {analysis.elevationGainM !== null && <ElevationChart rows={rows} />}
      <SplitsCard type={type} splits={analysis.splits} />
    </>
  );
}

/** When it was, and what the runner wrote about it. */
function About({ run }: { run: RunSummary }) {
  const { t, i18n } = useTranslation();
  const day = formatMediumDay(run.startedAt, run.utcOffsetMin, i18n.language);
  const time = formatTime(run.startedAt, run.utcOffsetMin, i18n.language);
  return (
    <Tiles>
      <TileRow>
        <Tile heading={t('activity.date')} label={`${t('activity.date')}: ${day}`} icon={<Icon name="calendar" color={colors.limeText} />}>
          <TileText>{day}</TileText>
        </Tile>
        <Tile heading={t('activity.start')} label={`${t('activity.start')}: ${time}`} icon={<Icon name="clock" color={colors.limeText} />}>
          <TileText>{time}</TileText>
        </Tile>
      </TileRow>
      {run.description !== null && (
        <Tile heading={t('edit.description')} label={`${t('edit.description')}: ${run.description}`}>
          <Body style={styles.description}>{run.description}</Body>
        </Tile>
      )}
    </Tiles>
  );
}

function GearAndLabels({ run: { gear, labels } }: { run: RunSummary }) {
  const { t } = useTranslation();
  const gearName = useGearName();
  const labelName = useLabelName();
  if (!gear && labels.length === 0) return null;
  return (
    <Tiles>
      {gear && (
        <Tile heading={t('gear.title')} label={t('gear.label', { name: gearName(gear) })} icon={<GearIcon kind={gear.kind} color={colors.limeText} size={20} />}>
          <TileText>{gearName(gear)}</TileText>
        </Tile>
      )}
      {labels.length > 0 && (
        <Tile heading={t('labels.title')} label={t('labels.of', { labels: labels.map(labelName).join(', ') })} icon={<Icon name="tag" color={colors.limeText} />}>
          <LabelTags labels={labels} />
        </Tile>
      )}
    </Tiles>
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
  const { t } = useTranslation();
  const [activity, setActivity] = useState<Activity | null>(null);
  const [sharing, setSharing] = useState(false);
  /** Does not change the setting, and stays when the image view was open. */
  const [showsMap, setShowsMap] = useState(mapSetting);
  const [trimming, setTrimming] = useState(false);
  const closeShare = useCallback(() => setSharing(false), []);
  const closeTrim = useCallback(() => setTrimming(false), []);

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
  const map = { showsMap, onShowOnce: () => setShowsMap(true), onMapSettings: () => onMapSettings(shown) };

  if (sharing && shareable) return <ImageScreen run={shown} analysis={shareable} images={images} onClose={closeShare} bottomInset={bottomInset} />;
  if (trimming && analysis) {
    return (
      <TrimScreen
        activity={current} analysis={analysis} showsMap={showsMap} onShowOnce={map.onShowOnce} onClose={closeTrim} bottomInset={bottomInset}
        onTrimmed={(trimmed) => {
          setActivity(trimmed);
          setTrimming(false);
        }}
      />
    );
  }
  return (
    <ScrollView contentContainerStyle={[styles.content, { paddingBottom: space[8] + bottomInset }]}>
      <ActivityBar
        activity={current} canShare={shareable !== null} onEdited={setActivity} onShare={() => setSharing(true)} onDeleted={onClose}
        onTrim={analysis && shown.pointCount >= MIN_KEPT_POINTS ? () => setTrimming(true) : null}
      />
      <Page
        title={nameOf(shown)}
        icon={
          <View style={styles.icon} accessible accessibilityRole="image" accessibilityLabel={t(`type.${shown.type}`)}>
            <TypeIcon type={shown.type} color={colors.limeText} size={32} />
          </View>
        }
      >
        <View style={styles.blocks}>
          <About run={shown} />
          <Card>
            <View style={styles.stats}>
              <Stats run={shown} analysis={analysis} />
            </View>
            {run.pointCount === 0 && <Body>{t(run.distanceM > 0 ? 'activity.noRouteText' : 'activity.noPointsText')}</Body>}
          </Card>
          {activity?.failed && <Notice error texts={[t('activity.failed')]} />}
          {analysis ? (
            <Details type={shown.type} analysis={analysis} images={images} {...map}>
              <GearAndLabels run={shown} />
            </Details>
          ) : (
            // Not before it is known whether there is a map: they would move.
            activity && (
              <>
                {images.length > 0 && <RouteCard points={NO_POINTS.points} images={images} {...map} />}
                <GearAndLabels run={shown} />
              </>
            )
          )}
        </View>
      </Page>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space[4], gap: space[6] },
  /** Beside the first line of a long name. */
  icon: { alignSelf: 'flex-start', marginTop: space[2] },
  // Belongs to the title.
  blocks: { gap: BLOCK_GAP, marginTop: -space[3] },
  description: { fontSize: 14, lineHeight: 20 },
  stats: { gap: 20 },
  // A long name can take two lines: the figures stay on one line.
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: space[4] },
});
