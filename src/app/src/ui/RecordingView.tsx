import { useEffect, useRef, useState, type ReactNode } from 'react';
import { BackHandler, ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { ActivityType } from '../core/activityType';
import type { ControllerView } from '../core/controller';
import { gpsStatus } from '../core/gps';
import { elapsedMs } from '../core/recorder';
import { onAppVisible } from '../platform/appState';
import { controller } from '../platform/recorder';
import { Button } from './Button';
import { formatDuration, formatKm } from './format';
import { StopButton } from './StopButton';
import { TypePicker } from './TypePicker';
import { Body, Display, Label, Wordmark } from './Text';
import { colors, space } from './tokens';

function Figure({ label, value, size, color }: { label: string; value: string; size: number; color?: string }) {
  return (
    <View accessible accessibilityLabel={`${label} ${value}`}>
      <Label style={styles.muted}>{label}</Label>
      <Display size={size} color={color} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Display>
    </View>
  );
}

type StatusProps = { text: string; isGood: boolean };

function Figures({ status, timeMs, distanceM }: { status: StatusProps; timeMs: number; distanceM: number }) {
  const { t, i18n } = useTranslation();
  return (
    <>
      <View style={[styles.status, status.isGood && styles.statusLime]}>
        <Body style={[styles.statusText, status.isGood && styles.statusTextLime]}>{status.text}</Body>
      </View>
      <Figure label={t('record.time')} value={formatDuration(timeMs)} size={96} color={colors.limeText} />
      <Figure
        label={t('record.distance')}
        value={t('record.km', { value: formatKm(distanceM, i18n.language) })}
        size={64}
      />
    </>
  );
}

type ReadyProps = { view: ControllerView; busy: boolean; notices: ReactNode; /** The last used type. */ firstType: ActivityType; onStart: (type: ActivityType) => void; onBack: () => void };

/** After Go: GPS searches for as long as this is visible, and nothing is recorded yet. */
export function ReadyView({ view, busy, notices, firstType, onStart, onBack }: ReadyProps) {
  const { t } = useTranslation();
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
        <Figures status={{ text: t(`gps.${gps}`), isGood: gps === 'ok' }} timeMs={0} distanceM={0} />
        <TypePicker chosen={type} onChoose={setType} disabled={busy} />
        {notices}
      </ScrollView>
      <View style={styles.controls}>
        <Button title={t('record.begin')} kind="primary" large disabled={busy} onPress={() => onStart(type)} />
      </View>
    </View>
  );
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

export function RecordingView(props: Props) {
  const { view, now, busy, notices, onPause, onResume, onStop, onAccessibleStop } = props;
  const { t } = useTranslation();
  const { state } = view;
  if (state.phase === 'idle') return null;
  const paused = state.phase === 'paused';
  const gps = gpsStatus(view, now);
  const statusText = paused ? t('record.paused') : t(`gps.${gps}`);

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <Wordmark />
        <Figures
          status={{ text: statusText, isGood: paused || gps === 'ok' }}
          timeMs={elapsedMs(state, now)} distanceM={state.distanceM}
        />
        {notices}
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
