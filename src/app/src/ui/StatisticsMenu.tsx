import { ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { GearIcon, Icon } from './Icon';
import { Page } from './Page';
import { Row } from './Row';
import { colors, space } from './tokens';
import { useBack } from './useBack';

type Props = { onDistance: () => void; onGear: () => void; onLabels: () => void; onBack: () => void; bottomInset: number };

export function StatisticsMenu({ onDistance, onGear, onLabels, onBack, bottomInset }: Props) {
  const { t } = useTranslation();
  useBack(onBack);
  return (
    <ScrollView contentContainerStyle={[styles.content, { paddingBottom: space[8] + bottomInset }]}>
      <Page title={t('statistics.title')}>
        <View style={styles.rows}>
          <Row
            compact title={t('statistics.distance')} status={t('statistics.distanceHint')} onOpen={onDistance}
            icon={<Icon name="chart" color={colors.limeText} size={32} weight={2} />}
          />
          <Row
            compact title={t('gear.title')} status={t('statistics.gearHint')} onOpen={onGear}
            icon={<GearIcon kind="shoes" color={colors.limeText} size={32} />}
          />
          <Row
            compact title={t('labels.title')} status={t('statistics.labelsHint')} onOpen={onLabels}
            icon={<Icon name="tag" color={colors.limeText} size={32} weight={2} />}
          />
        </View>
      </Page>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space[4], gap: space[4] },
  rows: { gap: space[2] },
});
