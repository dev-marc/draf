import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { ControllerView } from '../core/controller';
import { gpsStatus } from '../core/gps';
import { elapsedMs } from '../core/recorder';
import { Button } from './Button';
import { formatDuration, formatKm } from './format';
import { StopButton } from './StopButton';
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
  const { t, i18n } = useTranslation();
  const { state } = view;
  if (state.phase === 'idle') return null;
  const paused = state.phase === 'paused';
  const gps = gpsStatus(view, now);
  const statusText = paused ? t('record.paused') : t(`gps.${gps}`);

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <Wordmark />
        <View style={[styles.status, (paused || gps === 'ok') && styles.statusLime]}>
          <Body style={[styles.statusText, (paused || gps === 'ok') && styles.statusTextLime]}>
            {statusText}
          </Body>
        </View>
        <Figure
          label={t('record.time')}
          value={formatDuration(elapsedMs(state, now))}
          size={96}
          color={colors.limeText}
        />
        <Figure
          label={t('record.distance')}
          value={t('record.km', { value: formatKm(state.distanceM, i18n.language) })}
          size={64}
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
