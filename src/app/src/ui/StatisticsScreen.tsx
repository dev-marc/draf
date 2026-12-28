import { useEffect, useMemo, useRef } from 'react';
import { BackHandler, FlatList, Pressable, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import { useTranslation } from 'react-i18next';
import { momentIn, monthOf, monthRange, monthTotals, type Month, type TypeTotals } from '../core/months';
import type { RunSummary } from '../core/types';
import { ActivityRow } from './ActivityList';
import { DASH, formatKm, formatMonth, formatSeconds } from './format';
import { Icon, TypeIcon } from './Icon';
import { Card, Muted, Page } from './Page';
import { useRate } from './rate';
import { Stat } from './Stat';
import { Display, Label } from './Text';
import { colors, space } from './tokens';

/** How far a finger must move before it counts as a swipe, and before it changes the month. */
const SWIPE_FROM = 16;
const SWIPE_MIN = 48;

function Arrow({ name, label, disabled, onPress }: { name: 'left' | 'right'; label: string; disabled: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.arrow, pressed && styles.pressed, disabled && styles.disabled]}
    >
      <Icon name={name} color={colors.ink} size={24} />
    </Pressable>
  );
}

/** Of one type of activity in this month. */
function Totals({ totals }: { totals: TypeTotals }) {
  const { t, i18n } = useTranslation();
  const { type, count, distanceM, movingS, paceSPerKm } = totals;
  const rate = useRate(type);
  return (
    <Card>
      <View style={styles.type} accessible accessibilityRole="header">
        <TypeIcon type={type} color={colors.limeText} size={28} />
        <Label style={styles.typeName}>{t(`type.${type}`)}</Label>
        <Muted small>{count === 1 ? t('statistics.countOne') : t('statistics.count', { count })}</Muted>
      </View>
      <Stat main label={t('record.distance')} value={t('record.km', { value: formatKm(distanceM, i18n.language) })} />
      <View style={styles.row}>
        <Stat label={t('activity.movingTime')} value={movingS === null ? DASH : formatSeconds(movingS)} />
        <Stat label={rate.moving} {...rate.figure(paceSPerKm)} />
      </View>
    </Card>
  );
}

/** Reports a swipe to the side. Moving up and down still scrolls the list. */
function useSwipe(onSwipe: (toRight: boolean) => void) {
  const from = useRef({ x: 0, y: 0 });
  const place = ({ nativeEvent }: GestureResponderEvent) => ({ x: nativeEvent.pageX, y: nativeEvent.pageY });
  return {
    onStartShouldSetResponderCapture: (event: GestureResponderEvent) => {
      from.current = place(event);
      return false;
    },
    onMoveShouldSetResponderCapture: (event: GestureResponderEvent) => {
      const { x, y } = place(event);
      const moved = Math.abs(x - from.current.x);
      return moved > SWIPE_FROM && moved > 2 * Math.abs(y - from.current.y);
    },
    onResponderTerminationRequest: () => false,
    onResponderRelease: (event: GestureResponderEvent) => {
      const moved = place(event).x - from.current.x;
      if (Math.abs(moved) >= SWIPE_MIN) onSwipe(moved > 0);
    },
  };
}

type Props = {
  runs: RunSummary[];
  /** Ids of the runs with an active link. */
  shared: ReadonlySet<string>;
  /** Null for the current month. */
  month: Month | null;
  onMonth: (month: Month) => void;
  onOpen: (run: RunSummary) => void;
  onBack: () => void;
  /** Keeps its place while an activity is open. */
  hidden: boolean;
  bottomInset: number;
};

export function StatisticsScreen({ runs, shared, month, onMonth, onOpen, onBack, hidden, bottomInset }: Props) {
  const { t, i18n } = useTranslation();
  const now = Date.now();
  const current = monthOf(now, -new Date(now).getTimezoneOffset());
  const { first, last } = useMemo(() => monthRange(runs, current), [runs, current]);
  // The first month can be gone after deleting an activity.
  const shown = Math.min(Math.max(month ?? current, first), last);
  const totals = useMemo(() => monthTotals(runs, shown), [runs, shown]);
  const show = (next: Month) => {
    if (next >= first && next <= last) onMonth(next);
  };
  // As with pages: the finger pulls the earlier month in from the left.
  const swipe = useSwipe((toRight) => show(shown + (toRight ? -1 : 1)));
  const count = totals.runs.length;

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack();
      return true;
    });
    return () => subscription.remove();
  }, [onBack]);

  return (
    <View style={hidden ? styles.hidden : styles.screen} testID="statistics" {...swipe}>
      <FlatList
        // Each month starts at the top.
        key={shown}
        data={totals.runs}
        keyExtractor={(run) => run.id}
        extraData={shared}
        renderItem={({ item }) => <ActivityRow run={item} isShared={shared.has(item.id)} onOpen={onOpen} />}
        ListHeaderComponent={
          <View style={styles.header}>
            <Page title={t('statistics.title')}>
              <View style={styles.months}>
                <Arrow name="left" label={t('statistics.previous')} disabled={shown <= first} onPress={() => show(shown - 1)} />
                <Display size={28} style={styles.month} accessibilityLiveRegion="polite">{formatMonth(momentIn(shown), i18n.language)}</Display>
                <Arrow name="right" label={t('statistics.next')} disabled={shown >= last} onPress={() => show(shown + 1)} />
              </View>
              {totals.types.map((of) => <Totals key={of.type} totals={of} />)}
              {count === 0 ? (
                <Muted>{t('statistics.none')}</Muted>
              ) : (
                <Label accessibilityRole="header">{count === 1 ? t('statistics.countOne') : t('statistics.count', { count })}</Label>
              )}
            </Page>
          </View>
        }
        ListHeaderComponentStyle={styles.headerSpace}
        contentContainerStyle={[styles.content, { paddingBottom: space[8] + bottomInset }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  hidden: { display: 'none' },
  content: { padding: space[4], gap: space[2] },
  header: { gap: space[6] },
  headerSpace: { marginBottom: space[1] },
  months: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[2] },
  month: { flexShrink: 1, alignSelf: 'center', textAlign: 'center' },
  type: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  typeName: { flex: 1 },
  arrow: { width: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.lineStrong },
  pressed: { borderColor: colors.ink },
  disabled: { opacity: 0.4 },
  // A long name can take two lines: the figures stay on one line.
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: space[4] },
});
