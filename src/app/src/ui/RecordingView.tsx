import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { BackHandler, ScrollView, StyleSheet, View } from 'react-native';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import type { ActivityType } from '../core/activityType';
import { paceSPerKm } from '../core/analysis/analyze';
import type { Place } from '../core/analysis/geo';
import type { ControllerView } from '../core/controller';
import type { Gear } from '../core/gear';
import { isUsable } from '../core/distance';
import { gpsStatus } from '../core/gps';
import { begin } from '../core/live';
import { elapsedMs } from '../core/recorder';
import { onAppVisible } from '../platform/appState';
import { controller } from '../platform/recorder';
import { useScreenOn } from '../platform/screen';
import { Button } from './Button';
import { formatDuration, formatKm } from './format';
import { TypeIcon } from './Icon';
import { showMapNext, showMapOnce, showsMapNext, showsMapOf } from './mapSetting';
import { useRate } from './rate';
import { GearPicker } from './GearPicker';
import { RecordingMap } from './RecordingMap';
import { StopButton } from './StopButton';
import { TypePicker } from './TypePicker';
import { Body, Display, Label } from './Text';
import { colors, space } from './tokens';

type FigureProps = { label: string; /** For a screen reader, when the label is shortened. */ name?: string; value: string; unit?: string; size: number };

function Figure({ label, name = label, value, unit, size }: FigureProps) {
  return (
    <View accessible accessibilityLabel={[name, value, unit].filter(Boolean).join(' ')}>
      <Label>{label}</Label>
      <View style={styles.value}>
        <Display size={size} numberOfLines={1} adjustsFontSizeToFit style={styles.figure}>
          {value}
        </Display>
        {unit !== undefined && <Display size={16} style={styles.unit}>{unit}</Display>}
      </View>
    </View>
  );
}

const km = (t: TFunction): string => t('record.km', { value: '' }).trim();

/** The type, and below it the status of GPS or of the recording. */
function Strip({ type, status }: { type: ActivityType; status: string }) {
  const { t } = useTranslation();
  return (
    <View style={styles.strip}>
      <TypeIcon type={type} color={colors.limeText} size={28} />
      <View style={styles.type}>
        <Body style={styles.typeName}>{t(`type.${type}`)}</Body>
        <Body style={styles.statusText}>{status}</Body>
      </View>
    </View>
  );
}

type ReadyProps = {
  view: ControllerView; busy: boolean; notices: ReactNode;
  type: ActivityType; onType: (type: ActivityType) => void;
  gear: Gear | null; onGear: (gear: Gear | null) => void;
  /** With the last position, so that the map does not disappear until the recording has one. */
  onStart: (place: Place | null) => void;
  onMapSettings: () => void; onBack: () => void;
};

/** After Go: GPS searches for as long as this is visible, and nothing is recorded yet. */
export function ReadyView({ view, busy, notices, type, onType, gear, onGear, onStart, onMapSettings, onBack }: ReadyProps) {
  const { t } = useTranslation();
  const [now, setNow] = useState(Date.now);
  const [showsMap, setShowsMap] = useState(showsMapNext);
  const { found } = view;
  /** The last accurate one. Stays on the map when GPS gets weak, or stops while Draf is not visible. */
  const [place, setPlace] = useState<Place | null>(null);
  useEffect(() => {
    if (found && isUsable(found)) setPlace({ lat: found.lat, lon: found.lon });
  }, [found]);

  useEffect(() => {
    void controller.search();
    const unsubscribe = onAppVisible((isVisible) => void (isVisible ? controller.search() : controller.stopSearch()));
    // Without a new position, the status must still change.
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      clearInterval(timer);
      unsubscribe();
      void controller.stopSearch();
    };
  }, []);

  const back = useRef(onBack);
  back.current = busy ? () => {} : onBack;
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      back.current();
      return true;
    });
    return () => subscription.remove();
  }, []);

  function showOnce(): void {
    showMapNext();
    setShowsMap(true);
  }

  const gps = gpsStatus(view, Math.max(now, view.lastFixAt ?? 0));
  const live = useMemo(() => ({ ...begin(), position: place }), [place]);
  return (
    <View style={styles.screen}>
      <Strip type={type} status={t(`gps.${gps}`)} />
      <RecordingMap live={live} on={showsMap} onShowOnce={showOnce} onSettings={busy ? undefined : onMapSettings} />
      <ScrollView style={styles.below} contentContainerStyle={styles.ready}>
        {notices}
        <TypePicker chosen={type} onChoose={onType} disabled={busy} />
        <GearPicker gear={gear} onChoose={onGear} disabled={busy} />
      </ScrollView>
      <View style={styles.controls}>
        <Button title={t('record.begin')} kind="primary" large disabled={busy} onPress={() => onStart(place)} />
      </View>
    </View>
  );
}

type Props = {
  view: ControllerView;
  /** Where the runner was at Start, until the recording has a position. */
  startPlace: Place | null;
  now: number;
  busy: boolean;
  notices: ReactNode;
  onPause: () => void;
  onResume: () => void;
  onStop: () => void;
  onAccessibleStop: () => void;
};

type ActiveState = Exclude<ControllerView['state'], { phase: 'idle' }>;

export function RecordingView(props: Props) {
  const { state } = props.view;
  return state.phase === 'idle' ? null : <Recording {...props} state={state} />;
}

function Recording({ view, startPlace, state, now, busy, notices, onPause, onResume, onStop, onAccessibleStop }: Props & { state: ActiveState }) {
  const { t, i18n } = useTranslation();
  const { type } = state.run;
  const rate = useRate(type);
  const [showsMap, setShowsMap] = useState(() => showsMapOf(state.run.id));
  const paused = state.phase === 'paused';
  useScreenOn(showsMap && !paused);

  const live = useMemo(
    () => (state.live.position ? state.live : { ...state.live, position: startPlace }), [state.live, startPlace],
  );

  function showOnce(): void {
    showMapOnce(state.run.id);
    setShowsMap(true);
  }

  const gps = gpsStatus(view, now);
  const timeMs = elapsedMs(state, now);
  const currentPace = paused || gps !== 'ok' ? null : state.live.paceSPerKm;
  // The same calculation as on the page of the activity.
  const averagePace = paceSPerKm(timeMs / 1000, state.distanceM);
  // All equally important, so all the same size.
  const figures = [
    <Figure key="distance" label={t('record.distance')} value={formatKm(state.distanceM, i18n.language)} unit={km(t)} size={44} />,
    <Figure key="time" label={t('record.time')} value={formatDuration(timeMs)} size={44} />,
    <Figure key="current" label={rate.current} value={rate.format(currentPace)} unit={rate.unit} size={44} />,
    <Figure key="average" label={rate.averageShort} name={rate.average} value={rate.format(averagePace)} unit={rate.unit} size={44} />,
  ];
  return (
    <View style={styles.screen}>
      <Strip type={type} status={paused ? t('record.paused') : t(`gps.${gps}`)} />
      <RecordingMap live={live} on={showsMap} onShowOnce={showOnce} />
      <ScrollView style={styles.below} contentContainerStyle={styles.figures}>
        {notices}
        {[figures.slice(0, 2), figures.slice(2)].map((pair, i) => (
          <View key={i} style={styles.row}>
            {pair.map((figure) => <View key={figure.key} style={styles.cell}>{figure}</View>)}
          </View>
        ))}
      </ScrollView>
      <View style={styles.controls}>
        {paused ? (
          <>
            <Button title={t('record.resume')} kind="primary" large disabled={busy} onPress={onResume} />
            <StopButton onStop={onStop} onAccessibleStop={onAccessibleStop} />
          </>
        ) : (
          <Button title={t('record.pause')} kind="primary" large onPress={onPause} />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  ready: { paddingHorizontal: space[4], paddingTop: space[4], gap: space[4] },
  controls: { padding: space[4], gap: space[4] },
  value: { flexDirection: 'row', alignItems: 'flex-end', gap: space[1] },
  // Gets smaller when it does not fit, for example after 100 km.
  figure: { flexShrink: 1 },
  unit: { alignSelf: 'flex-end', marginBottom: space[1] },
  strip: { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: 60, paddingHorizontal: space[4], paddingVertical: space[2] },
  type: { flex: 1 },
  typeName: { fontWeight: '800', fontSize: 15, lineHeight: 20 },
  below: { flexGrow: 0, flexShrink: 1 },
  figures: { paddingHorizontal: space[4], paddingTop: space[4], gap: space[3] },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: space[4] },
  // As wide as the one next to it.
  cell: { flexGrow: 1, flexShrink: 1, flexBasis: 0 },
  statusText: { fontWeight: '800', fontSize: 13, lineHeight: 18 },
});
