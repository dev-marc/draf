import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { rulesOf, type ActivityType } from '../core/activityType';
import { isLastFigure, SHARE_PARTS, type ShareChoices, type SharePart } from '../core/sharing/choices';
import { TRIM_CHOICES } from '../core/sharing/trim';
import { formatMetres } from './format';
import { Card, Muted } from './Page';
import { Switch } from './Switch';
import { Body, Label } from './Text';
import { colors, space } from './tokens';

function Distances({ chosen, onChoose }: { chosen: number; onChoose: (metres: number) => void }) {
  const { t, i18n } = useTranslation();
  return (
    <>
      <Muted small>{t('share.each')}</Muted>
      <View style={styles.choices} accessibilityRole="radiogroup" accessibilityLabel={t('share.each')}>
        {TRIM_CHOICES.map((metres) => {
          const isChosen = metres === chosen;
          const value = formatMetres(metres, i18n.language);
          return (
            <Pressable
              key={metres}
              accessibilityRole="radio"
              accessibilityLabel={t('share.metres', { value })}
              accessibilityState={{ checked: isChosen }}
              onPress={() => onChoose(metres)}
              style={[styles.choice, isChosen && styles.chosen]}
            >
              <Label style={isChosen && styles.chosenText} numberOfLines={1} maxFontSizeMultiplier={1.3}>{value}</Label>
            </Pressable>
          );
        })}
      </View>
    </>
  );
}

export type PanelOptions = {
  type: ActivityType;
  choices: ShareChoices;
  onChange: (part: SharePart, on: boolean) => void;
  trims: boolean;
  onTrims: (on: boolean) => void;
  metres: number;
  onMetres: (metres: number) => void;
  /** Without it, there is nothing to choose about elevation. */
  hasElevation: boolean;
  hasDescription: boolean;
  hasLabels: boolean;
  hasGear: boolean;
  /** Whether the style can have a map. */
  hasMap: boolean;
  /** Without GPS points there is no route to hide, and the only figure is the total time. */
  hasPoints: boolean;
};

/** Everything that the runner can choose. */
export function SharePanel({
  type, choices, onChange, trims, onTrims, metres, onMetres, hasElevation, hasDescription, hasLabels, hasGear, hasMap, hasPoints,
}: PanelOptions) {
  const { t } = useTranslation();
  const isThere = (part: SharePart) =>
    (part !== 'elevation' || hasElevation) && (part !== 'description' || hasDescription) && (part !== 'labels' || hasLabels)
    && (part !== 'gear' || hasGear) && (part !== 'map' || hasMap)
    && (hasPoints || (part !== 'distance' && part !== 'moving'));
  const nameOfPart = (part: SharePart) =>
    t(!hasPoints && part === 'total' ? 'activity.totalTime' :
      rulesOf(type).usesSpeed && (part === 'moving' || part === 'total') ? `share.speedParts.${part}` : `share.parts.${part}`);
  return (
    <Card>
      <Label accessibilityRole="header">{t('share.what')}</Label>
      <Muted small>{t('image.what')}</Muted>
      {hasPoints && <Switch title={t('share.trim')} on={trims} onChange={onTrims} />}
      {!hasPoints ? null : trims ? (
        <>
          <Muted small>{t('share.trimText')}</Muted>
          <Distances chosen={metres} onChoose={onMetres} />
        </>
      ) : (
        <Body style={styles.warning} accessibilityLiveRegion="polite">{t('share.untrimmed')}</Body>
      )}
      <View>
        {SHARE_PARTS.filter(isThere).map((part) => {
          const isLast = isLastFigure(choices, part);
          return (
            <View key={part} style={styles.part}>
              <Switch
                title={nameOfPart(part)} on={choices[part]} onChange={(on) => onChange(part, on)} disabled={isLast}
              />
              {isLast && <Muted small>{t('share.last')}</Muted>}
            </View>
          );
        })}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  part: { paddingVertical: space[2], borderTopWidth: 1, borderTopColor: colors.line },
  choices: { flexDirection: 'row', gap: space[1] },
  choice: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.lineStrong },
  chosen: { backgroundColor: colors.lime, borderColor: colors.lime },
  chosenText: { color: colors.onLime },
  warning: { fontSize: 13, lineHeight: 18, color: colors.danger },
});
