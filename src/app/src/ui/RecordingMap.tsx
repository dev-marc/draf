import { lazy, Suspense } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { Live } from '../core/live';
import { Body } from './Text';
import { colors, space } from './tokens';

// Loaded only while the map is on, so that nothing is requested before.
const LiveMap = lazy(async () => require('./LiveMap') as typeof import('./LiveMap'));

/** The map during a recording. Its place always stays the same: when it is off, or without a position, it says so there. */
export function RecordingMap({ live, on }: { live: Live; on: boolean }) {
  const { t } = useTranslation();
  return (
    <View style={styles.frame}>
      {on && live.position ? (
        <Suspense fallback={null}>
          <LiveMap live={live} position={live.position} />
        </Suspense>
      ) : (
        <Body style={styles.empty}>{t(on ? 'record.mapWaits' : 'record.mapOff')}</Body>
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
  empty: { padding: space[4], textAlign: 'center' },
});
