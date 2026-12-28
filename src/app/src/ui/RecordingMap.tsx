import { lazy, Suspense } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { Live } from '../core/live';
import { Body } from './Text';
import { colors, mapColors, space } from './tokens';

// Loaded only while the map is on, so that nothing is requested before.
const LiveMap = lazy(async () => require('./LiveMap') as typeof import('./LiveMap'));

/** The map during a recording. Without a position there is no place to show yet. */
export function RecordingMap({ live }: { live: Live }) {
  const { t } = useTranslation();
  return (
    <View style={styles.frame}>
      {live.position ? (
        <Suspense fallback={null}>
          <LiveMap live={live} position={live.position} />
        </Suspense>
      ) : (
        <Body style={styles.searching}>{t('record.mapWaits')}</Body>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  // On a small phone, the map gets smaller and not the figures.
  frame: {
    flexGrow: 1, flexShrink: 1, flexBasis: 0, minHeight: 120, justifyContent: 'center', overflow: 'hidden',
    backgroundColor: mapColors.bg, borderBottomWidth: 4, borderBottomColor: colors.lime,
  },
  searching: { margin: space[3], paddingHorizontal: space[3], paddingVertical: space[2], textAlign: 'center', backgroundColor: colors.bg },
});
