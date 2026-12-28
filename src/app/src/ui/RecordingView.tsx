import { useEffect, useRef, useState, type ReactNode } from 'react';
import { BackHandler, ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { ActivityType } from '../core/activityType';
import { paceSPerKm } from '../core/analysis/analyze';
import type { ControllerView } from '../core/controller';
import { gpsStatus } from '../core/gps';
import { elapsedMs } from '../core/recorder';
import { onAppVisible } from '../platform/appState';
import { controller } from '../platform/recorder';
import { useScreenOn } from '../platform/screen';
import { Button } from './Button';
import { formatDuration, formatKm } from './format';
import { TypeIcon } from './Icon';
import { mapSetting } from './mapSetting';
import { useRate } from './rate';
import { RecordingMap } from './RecordingMap';
import { StopButton } from './StopButton';
import { Switch } from './Switch';
import { TypePicker } from './TypePicker';
import { Body, Display, Label, Wordmark } from './Text';
import { colors, space } from './tokens';

type FigureProps = { label: string; /** For a screen reader, when the label is shortened. */ name?: string; value: string; unit?: string; size: number; color?: string };

function Figure({ label, name = label, value, unit, size, color }: FigureProps) {
  return (
    <View accessible accessibilityLabel={[name, value, unit].filter(Boolean).join(' ')}>
      <Label style={styles.muted}>{label}</Label>
      <View style={styles.value}>
        <Display size={size} color={color} numberOfLines={1} adjustsFontSizeToFit style={styles.figure}>
          {value}
        </Display>
        {unit !== undefined && <Display size={16} style={styles.unit}>{unit}</Display>}
      </View>
    </View>
  );
}

type ReadyProps = { view: ControllerView; busy: boolean; notices: ReactNode; /** The last used type. */ firstType: ActivityType; onStart: (type: ActivityType) => void; onBack: () => void };

/** After Go: GPS searches for as long as this is visible, and nothing is recorded yet. */
export function ReadyView({ view, busy, notices, firstType, onStart, onBack }: ReadyProps) {
  const { t, i18n } = useTranslation();
  const [type, setType] = useState(firstType);
  const [now, setNow] = useState(Date.now);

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

  const gps = gpsStatus(view, Math.max(now, view.lastFixAt ?? 0));
  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <Wordmark />
        <View style={[styles.status, gps === 'ok' && styles.statusLime]}>
          <Body style={[styles.statusText, gps === 'ok' && styles.statusTextLime]}>{t(`gps.${gps}`)}</Body>
        </View>
        <Figure label={t('record.time')} value={formatDuration(0)} size={96} color={colors.limeText} />
        <Figure label={t('record.distance')} value={t('record.km', { value: formatKm(0, i18n.language) })} size={64} />
        <TypePicker chosen={type} onChoose={setType} disabled={busy} />
        {notices}
      </ScrollView>
      <View style={styles.controls}>
        <Button title={t('record.begin')} kind="primary" large disabled={busy} onPress={() => onStart(type)} />
      </View>
    </View>
  );
}

/** The choice of the runner for one recording. Outside the screen, because Android can make that again meanwhile. */
let mapChoice: { runId: string; on: boolean } | null = null;

function useMapChoice(runId: string): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(() => (mapChoice?.runId === runId ? mapChoice.on : mapSetting()));
  return [on, (next) => {
    mapChoice = { runId, on: next };
    setOn(next);
  }];
}

type Props = {
  view: ControllerView;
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

function Recording({ view, state, now, busy, notices, onPause, onResume, onStop, onAccessibleStop }: Props & { state: ActiveState }) {
  const { t, i18n } = useTranslation();
  const { type } = state.run;
  const rate = useRate(type);
  const [showsMap, setShowsMap] = useMapChoice(state.run.id);
  const paused = state.phase === 'paused';
  useScreenOn(showsMap && !paused);

  const gps = gpsStatus(view, now);
  const isGood = paused || gps === 'ok';
  const timeMs = elapsedMs(state, now);
  const currentPace = paused || gps !== 'ok' ? null : state.live.paceSPerKm;
  // The same calculation as on the page of the activity.
  const averagePace = paceSPerKm(timeMs / 1000, state.distanceM);
  const size = showsMap ? { main: 54, time: 38 } : { main: 88, time: 60 };

  const distance = (
    <Figure
      label={t('record.distance')} value={t('record.km', { value: formatKm(state.distanceM, i18n.language) })}
      size={size.main} color={colors.limeText}
    />
  );
  const time = <Figure label={t('record.time')} value={formatDuration(timeMs)} size={size.time} />;
  return (
    <View style={styles.screen}>
      <View style={styles.strip}>
        <TypeIcon type={type} color={colors.limeText} size={28} />
        <View style={styles.type}>
          <Body style={styles.typeName}>{t(`type.${type}`)}</Body>
          <Body style={[styles.statusText, isGood ? styles.statusTextLime : styles.muted]}>
            {paused ? t('record.paused') : t(`gps.${gps}`)}
          </Body>
        </View>
        <Switch title={t('record.map')} on={showsMap} onChange={setShowsMap} />
      </View>
      {showsMap && <RecordingMap live={state.live} />}
      <ScrollView style={showsMap ? styles.below : styles.screen} contentContainerStyle={[styles.figures, !showsMap && styles.figuresOnly]}>
        {notices}
        {showsMap ? (
          <View style={styles.row}>
            <View style={styles.main}>{distance}</View>
            <View style={styles.half}>{time}</View>
          </View>
        ) : (
          <>
            {distance}
            {time}
          </>
        )}
        <View style={styles.row}>
          <View style={styles.main}>
            <Figure label={rate.current} value={rate.format(currentPace)} unit={rate.unit} size={38} />
          </View>
          <View style={styles.half}>
            <Figure label={rate.averageShort} name={rate.average} value={rate.format(averagePace)} unit={rate.unit} size={38} />
          </View>
        </View>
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
  content: { padding: space[4], gap: space[6] },
  controls: { padding: space[4], gap: space[4] },
  muted: { color: colors.inkMuted },
  value: { flexDirection: 'row', alignItems: 'flex-end', gap: space[1] },
  // Gets smaller when it does not fit, for example after 100 km.
  figure: { flexShrink: 1 },
  unit: { alignSelf: 'flex-end', marginBottom: space[1] },
  strip: { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: 60, paddingHorizontal: space[4], paddingVertical: space[2] },
  type: { flex: 1 },
  typeName: { fontWeight: '800', fontSize: 15, lineHeight: 20 },
  below: { flexGrow: 0, flexShrink: 1 },
  figures: { paddingHorizontal: space[4], paddingTop: space[4], gap: space[3] },
  figuresOnly: { flexGrow: 1, justifyContent: 'center', gap: space[6] },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: space[4] },
  // Wide enough for 9.99 km on a phone of 360 dp.
  main: { flex: 1.5 },
  half: { flex: 1 },
  status: {
    alignSelf: 'flex-start',
    paddingHorizontal: space[2],
    paddingVertical: space[1],
    borderWidth: 1,
    borderColor: colors.lineStrong,
  },
  statusLime: { borderColor: colors.limeSoft, backgroundColor: colors.limeSoft },
  statusText: { fontWeight: '800', fontSize: 13, lineHeight: 18 },
  statusTextLime: { color: colors.limeText },
});
