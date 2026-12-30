import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { ActivityType } from '../core/activityType';
import type { GearInfo } from '../core/gear';
import {
  chartPoints, firstMonth, groupRuns, periodOf, rateType, runsOf, runsSince, SPANS, startOf, totalsOf, typesOf, UNITS, weekOf,
  type Group, type Period, type Span, type Subject, type Totals, type Unit,
} from '../core/statistics';
import type { RunSummary } from '../core/types';
import { store } from '../platform/recorder';
import { ActivityRow } from './ActivityList';
import { Dropdown, type Option } from './Dropdown';
import { Figures, useTotals } from './Figures';
import { formatGearKm, formatMetres, formatMonth, formatWeek } from './format';
import { loadGear, useGearName } from './gear';
import { GearForm } from './GearForm';
import { Icon, TypeIcon } from './Icon';
import { useLabelName } from './labels';
import { Muted, Page } from './Page';
import { Arrow } from './Row';
import { Label } from './Text';
import { colors, space } from './tokens';
import { useCount } from './TotalRow';
import { TotalsChart } from './TotalsChart';
import { useBack } from './useBack';

/** What the runner did on the page. It is kept outside it, because it must survive a visit to the settings. */
export type DetailView = { subject: Subject; span: Span; type: ActivityType | null; open: Period[] };

export const firstView = (subject: Subject): DetailView => ({ subject, span: 'all', type: null, open: [] });

function lastUnit(): Unit {
  try {
    return store.statisticsUnit();
  } catch {
    return 'month';
  }
}

function UnitChoice({ unit, onChoose }: { unit: Unit; onChoose: (unit: Unit) => void }) {
  const { t } = useTranslation();
  return (
    <View style={styles.units} accessibilityRole="radiogroup" accessibilityLabel={t('statistics.unit')}>
      {UNITS.map((of) => {
        const isChosen = of === unit;
        const name = t(`statistics.units.${of}`);
        return (
          <Pressable
            key={of} accessibilityRole="radio" accessibilityLabel={name} accessibilityState={{ checked: isChosen }} onPress={() => onChoose(of)}
            style={[styles.unit, isChosen && styles.chosen]}
          >
            <Label style={isChosen && styles.chosenText}>{name}</Label>
          </Pressable>
        );
      })}
    </View>
  );
}

function Total({ totals, rate, children }: { totals: Totals; rate: ActivityType; children: ReactNode }) {
  const { t } = useTranslation();
  const count = useCount()(totals.count);
  const { spoken, ...figures } = useTotals(rate)(totals);
  return (
    <View style={styles.card}>
      <View style={styles.figures} accessible accessibilityLabel={`${t('statistics.total')}, ${count}, ${spoken}`}>
        <View style={styles.line}>
          <Label style={styles.grow}>{t('statistics.total')}</Label>
          <Muted small>{count}</Muted>
        </View>
        <Figures {...figures} />
      </View>
      {children}
    </View>
  );
}

type GroupProps = { group: Group; unit: Unit; rate: ActivityType; isOpen: boolean; onToggle: (period: Period) => void };

/** One month or week. */
function GroupRow({ group: { period, totals }, unit, rate, isOpen, onToggle }: GroupProps) {
  const { t, i18n } = useTranslation();
  const count = useCount()(totals.count);
  const { spoken, ...figures } = useTotals(rate)(totals);
  const week = unit === 'week' ? weekOf(period) : null;
  const name = week ? t('statistics.week', { week: week.number }) : formatMonth(startOf('month', period), i18n.language);
  const dates = week && formatWeek(week.monday, week.sunday, i18n.language);
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={[name, dates, count, spoken].filter(Boolean).join(', ')} accessibilityState={{ expanded: isOpen }}
      onPress={() => onToggle(period)} style={({ pressed }) => [styles.card, styles.figures, isOpen && styles.open, pressed && styles.pressed]}
    >
      <View style={styles.line}>
        <View style={styles.grow}>
          <Label>{name}</Label>
          {dates && <Muted small>{dates}</Muted>}
        </View>
        <Muted small>{count}</Muted>
        <Arrow down={!isOpen} up={isOpen} />
      </View>
      <Figures {...figures} />
    </Pressable>
  );
}

type Item = { key: string; group: Group; run?: undefined } | { key: string; run: RunSummary; group?: undefined };

type Props = {
  runs: RunSummary[];
  view: DetailView;
  onView: (view: DetailView) => void;
  onOpen: (run: RunSummary) => void;
  onBack: () => void;
  /** Keeps its place while an activity is open. */
  hidden: boolean;
  bottomInset: number;
};

/** Everything about a type, a piece of gear or a label. */
export function StatisticsDetail({ runs, view, onView, onOpen, onBack, hidden, bottomInset }: Props) {
  const { t, i18n } = useTranslation();
  const labelName = useLabelName();
  const gearName = useGearName();
  const { subject, span, open } = view;
  const [unit, setUnit] = useState(lastUnit);
  const [allGear, setAllGear] = useState(loadGear);
  const [isEditing, setIsEditing] = useState(false);
  const gear: GearInfo | undefined = subject.of === 'gear' ? allGear?.find(({ id }) => id === subject.id) : undefined;

  const now = Date.now();
  const offset = -new Date(now).getTimezoneOffset();
  const [month, period] = [periodOf('month', now, offset), periodOf(unit, now, offset)];
  const mine = useMemo(() => runsOf(runs, subject), [runs, subject]);
  const types = useMemo(() => typesOf(mine), [mine]);
  // It can be gone after changing or deleting an activity.
  const type = types.length > 1 && view.type !== null && types.includes(view.type) ? view.type : null;
  const { shown, groups, points } = useMemo(() => {
    const from = firstMonth(span, month);
    const shownRuns = runsSince(mine, from).filter((run) => type === null || run.type === type);
    const grouped = groupRuns(shownRuns, unit);
    return { shown: shownRuns, groups: grouped, points: chartPoints(grouped, unit, from, period) };
  }, [mine, type, span, unit, month, period]);
  const rate = rateType(typesOf(shown));
  const items = useMemo(() => groups.flatMap((group): Item[] => [
    { key: `group ${group.period}`, group },
    ...(open.includes(group.period) ? group.runs.map((run) => ({ key: run.id, run })) : []),
  ]), [groups, open]);

  /** Everything about it can be deleted from an activity and from the settings. */
  const isGone = !hidden && (subject.of === 'gear' ? !gear : mine.length === 0);
  useBack(onBack, !hidden);
  useEffect(() => {
    if (isGone) onBack();
  }, [isGone, onBack]);
  // So that it does not come back by itself when the type occurs again.
  const lostType = !hidden && view.type !== null && type === null;
  useEffect(() => {
    if (lostType) onView({ ...view, type: null });
  }, [lostType, onView, view]);
  if (isGone) return null;

  function chooseUnit(next: Unit): void {
    if (next === unit) return;
    setUnit(next);
    // A month and a week have different numbers.
    onView({ ...view, open: [] });
    try {
      store.setStatisticsUnit(next);
    } catch {
      // Only the next visit starts with the other one.
    }
  }

  const toggle = (of: Period) => onView({ ...view, open: open.includes(of) ? open.filter((other) => other !== of) : [...open, of] });
  const title = subject.of === 'type' ? t(`type.${subject.type}`) : subject.of === 'label' ? labelName(subject.label) : gear ? gearName(gear) : '';
  const spans = SPANS.map((value): Option<Span> => ({ value, text: t(`statistics.spans.${value}`), short: t(`statistics.spansShort.${value}`) }));
  const typeOptions: Option<ActivityType | null>[] = [
    { value: null, text: t('statistics.allTypes') },
    ...types.map((value) => ({ value, text: t(`type.${value}`), icon: (color: string) => <TypeIcon type={value} color={color} /> })),
  ];

  return (
    <>
      <FlatList
        style={hidden && styles.hidden}
        data={items}
        keyExtractor={({ key }) => key}
        renderItem={({ item }) => (item.run
          ? <ActivityRow run={item.run} onOpen={onOpen} />
          : <GroupRow group={item.group} unit={unit} rate={rate} isOpen={open.includes(item.group.period)} onToggle={toggle} />)}
        ListHeaderComponent={
          <View style={styles.header}>
            <Page
              title={title}
              action={gear && (
                <Pressable
                  accessibilityRole="button" accessibilityLabel={t('statistics.edit')} accessibilityHint={t('gear.change')}
                  onPress={() => setIsEditing(true)} style={styles.edit}
                >
                  <Icon name="pencil" color={colors.limeText} />
                  <Label style={styles.editText}>{t('statistics.edit')}</Label>
                </Pressable>
              )}
            >
              {mine.length === 0 ? <Muted>{t('statistics.noGear')}</Muted> : (
                <>
                  <UnitChoice unit={unit} onChoose={chooseUnit} />
                  <View style={styles.filters}>
                    <Dropdown label={t('statistics.period')} options={spans} chosen={span} onChoose={(value) => onView({ ...view, span: value })} />
                    {types.length > 1 && (
                      <Dropdown
                        label={t('statistics.type')} options={typeOptions} chosen={type} onChoose={(value) => onView({ ...view, type: value })} side="right"
                      />
                    )}
                  </View>
                  {shown.length === 0 && <Muted>{t('statistics.none')}</Muted>}
                </>
              )}
              {shown.length > 0 && (
                <Total totals={totalsOf(shown)} rate={rate}>{startLine()}</Total>
              )}
              {shown.length === 0 && startLine() && <View style={styles.card}>{startLine()}</View>}
              {/* Another choice starts without a chosen month or week. */}
              {shown.length > 0 && <TotalsChart key={`${unit} ${span} ${type}`} points={points} unit={unit} />}
            </Page>
          </View>
        }
        ListHeaderComponentStyle={styles.headerSpace}
        contentContainerStyle={[styles.content, { paddingBottom: space[8] + bottomInset }]}
      />
      {isEditing && gear && (
        <GearForm
          gear={gear} onClose={() => setIsEditing(false)}
          onSaved={() => {
            setIsEditing(false);
            setAllGear(loadGear());
          }}
          onDeleted={onBack}
        />
      )}
    </>
  );

  /** Always of all time, as in the list. */
  function startLine(): ReactNode {
    if (!gear || gear.startKm === 0) return null;
    const total = gear.startKm * 1000 + totalsOf(mine).distanceM;
    return (
      <View style={shown.length > 0 && styles.start}>
        <Muted small>{t('statistics.withStart', { start: formatMetres(gear.startKm, i18n.language), total: formatGearKm(total, i18n.language) })}</Muted>
      </View>
    );
  }
}

const styles = StyleSheet.create({
  hidden: { display: 'none' },
  content: { padding: space[4], gap: space[2] },
  header: { gap: space[4] },
  headerSpace: { marginBottom: space[2] },
  units: { flexDirection: 'row' },
  unit: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.lineStrong },
  chosen: { backgroundColor: colors.lime, borderColor: colors.lime },
  chosenText: { color: colors.onLime },
  filters: { flexDirection: 'row', alignItems: 'flex-end', gap: space[2] },
  card: { gap: space[2], paddingHorizontal: space[4], paddingVertical: 10, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  figures: { gap: space[1] },
  open: { borderBottomWidth: 2, borderBottomColor: colors.lime },
  pressed: { borderColor: colors.ink },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  grow: { flex: 1 },
  start: { borderTopWidth: 1, borderTopColor: colors.line, paddingTop: space[2] },
  edit: { minHeight: 48, marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', gap: 6 },
  editText: { color: colors.limeText, textTransform: 'none' },
});
