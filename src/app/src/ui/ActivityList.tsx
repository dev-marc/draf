import type { ReactElement } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { paceSPerKm } from '../core/analysis/analyze';
import { nameOf } from '../core/runName';
import type { RunSummary } from '../core/types';
import { DASH, formatDay, formatKm, formatSeconds, formatShortDay, formatTime } from './format';
import { TypeIcon } from './Icon';
import { Muted, TITLE_SIZE } from './Page';
import { useRate } from './rate';
import { ShareIcon } from './ShareIcon';
import { Body, Display, Label } from './Text';
import { colors, space } from './tokens';

export function ActivityRow({ run, isShared, onOpen }: { run: RunSummary; isShared: boolean; onOpen: (run: RunSummary) => void }) {
  const { t, i18n } = useTranslation();
  const { type, startedAt, utcOffsetMin, movingS } = run;
  const rate = useRate(type);
  const time = formatTime(startedAt, utcOffsetMin, i18n.language);
  const distance = t('record.km', { value: formatKm(run.distanceM, i18n.language) });
  const duration = movingS === null ? DASH : formatSeconds(movingS);
  const day = formatDay(startedAt, utcOffsetMin, i18n.language);
  const name = nameOf(run);
  const pace = movingS === null ? null : paceSPerKm(movingS, run.distanceM);
  const { value, unit } = rate.figure(pace);
  const figures = movingS === null
    ? t('list.openLabelNoTime', { name, day, time, distance })
    : pace === null
    ? t('list.openLabelNoPace', { name, day, time, distance, duration })
    : t(rate.isSpeed ? 'list.openLabelSpeed' : 'list.openLabel', { name, day, time, distance, duration, pace: value });
  const label = `${t(`type.${type}`)}, ${figures}`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={isShared ? `${label}, ${t('list.shared')}` : label}
      onPress={() => onOpen(run)}
      style={({ pressed }) => [styles.item, pressed && styles.pressed]}
    >
      <View style={styles.type}>
        <TypeIcon type={type} color={colors.limeText} />
      </View>
      <View style={styles.text}>
        <Body style={styles.name} numberOfLines={2}>{name}</Body>
        <View style={styles.line}>
          <Label style={styles.muted}>{formatShortDay(startedAt, utcOffsetMin, i18n.language)}</Label>
          <Body style={styles.time}>{time}</Body>
        </View>
        <View style={styles.figures}>
          <Display size={22} color={colors.limeText}>{distance}</Display>
          <Display size={22}>{duration}</Display>
          <View style={styles.pace}>
            <Display size={22}>{value}</Display>
            {unit !== undefined && <Muted small>{unit}</Muted>}
          </View>
        </View>
      </View>
      {isShared && <ShareIcon />}
      <View style={styles.arrow} />
    </Pressable>
  );
}

type Props = {
  runs: RunSummary[];
  /** Ids of the runs with an active link. */
  shared: ReadonlySet<string>;
  header: ReactElement;
  bottomInset: number;
  onOpen: (run: RunSummary) => void;
  /** Keeps its place in the list while an activity is open. */
  hidden: boolean;
};

export function ActivityList({ runs, shared, header, bottomInset, onOpen, hidden }: Props) {
  const { t } = useTranslation();
  return (
    <FlatList
      style={hidden && styles.hidden}
      data={runs}
      keyExtractor={(run) => run.id}
      extraData={shared}
      renderItem={({ item }) => <ActivityRow run={item} isShared={shared.has(item.id)} onOpen={onOpen} />}
      ListHeaderComponent={
        <View style={styles.header}>
          {header}
          <Display size={TITLE_SIZE} accessibilityRole="header">
            {t('list.title')}
          </Display>
        </View>
      }
      ListHeaderComponentStyle={styles.headerSpace}
      ListEmptyComponent={<Body style={styles.muted}>{t('list.empty')}</Body>}
      contentContainerStyle={[styles.content, { paddingBottom: space[8] + bottomInset }]}
    />
  );
}

const styles = StyleSheet.create({
  hidden: { display: 'none' },
  content: { padding: space[4], gap: space[2] },
  header: { gap: space[6] },
  headerSpace: { marginBottom: space[4] },
  item: {
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: space[4],
    paddingVertical: space[3],
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  pressed: { borderColor: colors.ink },
  type: { alignSelf: 'flex-start' },
  text: { flex: 1, gap: 6 },
  name: { fontWeight: '800', lineHeight: 22 },
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space[2] },
  time: { fontSize: 13, lineHeight: 18, color: colors.inkMuted },
  figures: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space[3], rowGap: space[1] },
  pace: { flexDirection: 'row', alignItems: 'flex-end', gap: space[1] },
  arrow: {
    width: 10,
    height: 10,
    borderTopWidth: 2,
    borderRightWidth: 2,
    borderColor: colors.inkMuted,
    transform: [{ rotate: '45deg' }],
  },
  muted: { color: colors.inkMuted },
});
