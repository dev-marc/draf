import { useState, type ReactElement } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { gpxFileName, writeGpx } from '../core/gpx';
import type { RunSummary } from '../core/types';
import { store } from '../platform/recorder';
import { shareGpx } from '../platform/share';
import { Button } from './Button';
import { formatDay, formatDuration, formatKm, formatShort, formatTime } from './format';
import { Notice } from './Notice';
import { Body, Display, Label } from './Text';
import { colors, space } from './tokens';

function Activity({ run }: { run: RunSummary }) {
  const { t, i18n } = useTranslation();
  const [sharing, setSharing] = useState(false);
  const [failed, setFailed] = useState(false);
  const { startedAt, utcOffsetMin } = run;
  const day = formatDay(startedAt, utcOffsetMin, i18n.language);
  const date = formatShort(startedAt, utcOffsetMin, i18n.language);

  async function share() {
    setSharing(true);
    setFailed(false);
    try {
      const data = store.loadRun(run.id);
      if (!data) throw new Error('run_not_found');
      await shareGpx(
        gpxFileName(startedAt, utcOffsetMin),
        writeGpx(data, t('gpx.name', { date })),
        t('list.download'),
      );
    } catch {
      setFailed(true);
    } finally {
      setSharing(false);
    }
  }

  return (
    <View style={styles.card}>
      <View>
        <Label>{day}</Label>
        <Body style={styles.muted}>{formatTime(startedAt, utcOffsetMin, i18n.language)}</Body>
      </View>
      <View style={styles.figures}>
        <View accessible accessibilityLabel={`${t('record.distance')} ${t('record.km', { value: formatKm(run.distanceM, i18n.language) })}`}>
          <Label style={styles.muted}>{t('record.distance')}</Label>
          <Display size={28} color={colors.limeText}>
            {t('record.km', { value: formatKm(run.distanceM, i18n.language) })}
          </Display>
        </View>
        <View accessible accessibilityLabel={`${t('record.time')} ${formatDuration(run.elapsedMs)}`}>
          <Label style={styles.muted}>{t('record.time')}</Label>
          <Display size={28}>{formatDuration(run.elapsedMs)}</Display>
        </View>
      </View>
      {run.pointCount > 0 ? (
        <Button
          title={t('list.download')}
          accessibilityLabel={t('list.downloadLabel', { date: `${day} ${formatTime(startedAt, utcOffsetMin, i18n.language)}` })}
          disabled={sharing}
          onPress={() => void share()}
        />
      ) : (
        <Button title={t('list.noPoints')} disabled />
      )}
      {failed && <Notice error texts={[t('list.shareFailed')]} />}
    </View>
  );
}

type Props = { runs: RunSummary[]; header: ReactElement; bottomInset: number };

export function ActivityList({ runs, header, bottomInset }: Props) {
  const { t } = useTranslation();
  return (
    <FlatList
      data={runs}
      keyExtractor={(run) => run.id}
      renderItem={({ item }) => <Activity run={item} />}
      ListHeaderComponent={
        <View style={styles.header}>
          {header}
          <Display size={32} accessibilityRole="header">
            {t('list.title')}
          </Display>
        </View>
      }
      ListEmptyComponent={<Body style={styles.muted}>{t('list.empty')}</Body>}
      contentContainerStyle={[styles.content, { paddingBottom: space[8] + bottomInset }]}
    />
  );
}

const styles = StyleSheet.create({
  content: { padding: space[4], gap: space[4] },
  header: { gap: space[6] },
  card: {
    gap: space[4],
    padding: space[4],
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  figures: { flexDirection: 'row', flexWrap: 'wrap', gap: space[8] },
  muted: { color: colors.inkMuted },
});
