import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { ActivityType } from '../core/activityType';
import { labelKey } from '../core/labels';
import { labelTotals, typeTotals, type LabelTotals } from '../core/statistics';
import type { RunSummary } from '../core/types';
import { store } from '../platform/recorder';
import { Icon, TypeIcon } from './Icon';
import { useLabelName } from './labels';
import { Muted, Page } from './Page';
import { Label } from './Text';
import { colors, space } from './tokens';
import { TotalRow } from './TotalRow';
import { useBack } from './useBack';

type Props<T> = { runs: RunSummary[]; onOpen: (of: T) => void; onBack: () => void; bottomInset: number };

export function TypeTotalsScreen({ runs, onOpen, onBack, bottomInset }: Props<ActivityType>) {
  const { t } = useTranslation();
  const types = useMemo(() => typeTotals(runs), [runs]);
  useBack(onBack);
  return (
    <ScrollView contentContainerStyle={[styles.content, { paddingBottom: space[8] + bottomInset }]}>
      <Page title={t('statistics.distance')}>
        {types.length === 0 && <Muted>{t('statistics.noTypes')}</Muted>}
        <View style={styles.rows}>
          {types.map(({ type, distanceM, count }) => (
            <TotalRow
              key={type} icon={<TypeIcon type={type} color={colors.limeText} size={28} />} name={t(`type.${type}`)}
              distanceM={distanceM} count={count} onOpen={() => onOpen(type)}
            />
          ))}
        </View>
      </Page>
    </ScrollView>
  );
}

/** By key. When they cannot be read, the page still has the figures. */
function hiddenLabels(): Set<string> {
  try {
    return new Set(store.listLabels().filter(({ isHidden }) => isHidden).map(({ label }) => labelKey(label)));
  } catch {
    return new Set();
  }
}

export function LabelTotalsScreen({ runs, onOpen, onBack, bottomInset }: Props<string>) {
  const { t } = useTranslation();
  const nameOf = useLabelName();
  const [hidden] = useState(hiddenLabels);
  const labels = useMemo(() => labelTotals(runs), [runs]);
  const isHidden = ({ label }: LabelTotals) => hidden.has(labelKey(label));
  const last = labels.filter(isHidden);
  const rows = (of: LabelTotals[]) => of.map(({ label, distanceM, count }) => (
    <TotalRow
      key={label} icon={<Icon name="tag" color={colors.limeText} size={28} weight={2} />} name={nameOf(label)}
      distanceM={distanceM} count={count} onOpen={() => onOpen(label)}
    />
  ));
  useBack(onBack);
  return (
    <ScrollView contentContainerStyle={[styles.content, { paddingBottom: space[8] + bottomInset }]}>
      <Page title={t('labels.title')}>
        {labels.length === 0 && <Muted>{t('statistics.noLabels')}</Muted>}
        {last.length < labels.length && <View style={styles.rows}>{rows(labels.filter((of) => !isHidden(of)))}</View>}
        {last.length > 0 && (
          <View style={styles.rows}>
            <Label style={styles.heading} accessibilityRole="header">{t('statistics.hidden')}</Label>
            {rows(last)}
          </View>
        )}
      </Page>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space[4], gap: space[4] },
  rows: { gap: space[2] },
  heading: { color: colors.inkMuted },
});
