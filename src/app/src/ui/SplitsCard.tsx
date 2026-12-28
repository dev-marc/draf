import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { paceSPerKm, type Split } from '../core/analysis/analyze';
import type { ActivityType } from '../core/activityType';
import { formatKm, formatMetres, formatSeconds } from './format';
import { Card, Muted } from './Page';
import { useRate } from './rate';
import { Body, Label } from './Text';
import { colors } from './tokens';

/** The last split can be shorter than a kilometre; it then shows its distance. */
const isWhole = (split: Split) => Math.round(split.distanceM) >= 1000;

export function SplitsCard({ splits, type }: { splits: Split[]; type: ActivityType }) {
  const { t, i18n } = useTranslation();
  const rate = useRate(type);
  // Without altitude data, there is no climb in any split.
  const hasClimb = splits.some((split) => split.elevationGainM !== null);
  const heads = [t('splits.km'), t('splits.time'), rate.column, ...(hasClimb ? [t('splits.climb')] : [])];
  return (
    <Card>
      <Label accessibilityRole="header">{t('splits.title')}</Label>
      {splits.length === 0 ? (
        <Muted>{t('splits.none')}</Muted>
      ) : (
        <View>
          {/* Each row reads its own column names. */}
          <View style={styles.row} importantForAccessibility="no-hide-descendants">
            {heads.map((head, i) => (
              <Body key={head} style={[styles.cell, styles.head, i === 0 && styles.first]}>{head}</Body>
            ))}
          </View>
          {splits.map((split) => {
            const climb = split.elevationGainM;
            const cells = [
              isWhole(split) ? String(split.index) : formatKm(split.distanceM, i18n.language),
              formatSeconds(split.durationS),
              rate.format(paceSPerKm(split.durationS, split.distanceM)),
              ...(climb === null ? [] : [`${formatMetres(climb, i18n.language)} ${t('activity.metres')}`]),
            ];
            return (
              <View
                key={split.index}
                style={[styles.row, styles.line]}
                accessible
                accessibilityLabel={cells.map((cell, i) => `${heads[i]} ${cell}`).join(', ')}
              >
                {cells.map((cell, i) => (
                  <Body key={i} style={[styles.cell, i === 0 && styles.first]}>{cell}</Body>
                ))}
              </View>
            );
          })}
        </View>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', paddingVertical: 10 },
  line: { borderTopWidth: 1, borderColor: colors.line },
  cell: { flex: 1, textAlign: 'right', fontVariant: ['tabular-nums'] },
  first: { textAlign: 'left' },
  head: { fontSize: 13, color: colors.inkMuted },
});
