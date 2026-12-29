import { ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { GearIcon, Icon } from './Icon';
import { Page } from './Page';
import { Row } from './Row';
import { colors, space } from './tokens';
import { useBack } from './useBack';

type Props = { onDistance: () => void; onGear: () => void; onBack: () => void; bottomInset: number };

export function StatisticsMenu({ onDistance, onGear, onBack, bottomInset }: Props) {
  const { t } = useTranslation();
  useBack(onBack);
  return (
    <ScrollView contentContainerStyle={[styles.content, { paddingBottom: space[8] + bottomInset }]}>
      <Page title={t('statistics.title')}>
        <View style={styles.rows}>
          <Row
            title={t('statistics.distance')} status={t('statistics.distanceHint')} onOpen={onDistance}
            icon={<Icon name="chart" color={colors.limeText} size={32} weight={2} />}
          />
          <Row
            title={t('gear.title')} status={t('statistics.gearHint')} onOpen={onGear}
            icon={<GearIcon kind="shoes" color={colors.limeText} size={32} />}
          />
        </View>
      </Page>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space[4], gap: space[6] },
  rows: { gap: space[2] },
});
