import { lazy, Suspense } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { Live } from '../core/live';
import { MapOff } from './MapOff';
import { Body } from './Text';
import { colors, mapColors, space } from './tokens';

// Loaded only while the map is on, so that nothing is requested before.
const LiveMap = lazy(async () => require('./LiveMap') as typeof import('./LiveMap'));

type Props = {
  live: Live; on: boolean; onShowOnce: () => void;
  /** Only before the start. */
  onSettings?: () => void;
};

/** The map before and during a recording. Its place always stays the same: when it is off, or without a position, it says so there. */
export function RecordingMap({ live, on, onShowOnce, onSettings }: Props) {
  const { t } = useTranslation();
  return (
    <View style={[styles.frame, !on && styles.off]}>
      {!on ? (
        // Scrolls when large text does not fit on a small phone.
        <ScrollView contentContainerStyle={styles.offContent}>
          <MapOff onGreen onShowOnce={onShowOnce} onSettings={onSettings} />
        </ScrollView>
      ) : live.position ? (
        <Suspense fallback={null}>
          <LiveMap live={live} position={live.position} />
        </Suspense>
      ) : (
        <Body style={styles.empty}>{t('record.mapWaits')}</Body>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  // On a small phone, the map gets smaller and not the figures.
  frame: {
    flexGrow: 1, flexShrink: 1, flexBasis: 0, minHeight: 96, justifyContent: 'center', overflow: 'hidden',
    backgroundColor: colors.surface, borderBottomWidth: 4, borderBottomColor: colors.lime,
  },
  off: { backgroundColor: mapColors.plain },
  offContent: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: space[1] },
  empty: { padding: space[4], textAlign: 'center' },
});
