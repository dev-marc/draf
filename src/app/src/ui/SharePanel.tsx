import { useState } from 'react';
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

function Distances({ chosen, onChoose, disabled }: { chosen: number; onChoose: (metres: number) => void; disabled: boolean }) {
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
              accessibilityState={{ checked: isChosen, disabled }}
              disabled={disabled}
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

type Props = {
  type: ActivityType;
  choices: ShareChoices;
  onChange: (part: SharePart, on: boolean) => void;
  trims: boolean;
  onTrims: (on: boolean) => void;
  metres: number;
  onMetres: (metres: number) => void;
  /** Without it, neither the map nor the shape is shared. */
  hasRoute: boolean;
  /** Without it, there is nothing to choose about elevation. */
  hasElevation: boolean;
  hasDescription: boolean;
  disabled: boolean;
};

/** Everything that the runner can choose. The labels say what is shared, also while it is collapsed. */
export function SharePanel({ type, choices, onChange, trims, onTrims, metres, onMetres, hasRoute, hasElevation, hasDescription, disabled }: Props) {
  const { t, i18n } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const ends = trims ? t('share.hidden', { value: formatMetres(metres, i18n.language) }) : t('share.visible');
  const nameOfPart = (part: SharePart) =>
    t(rulesOf(type).usesSpeed && (part === 'moving' || part === 'total') ? `share.speedParts.${part}` : `share.parts.${part}`);
  // Not a choice, so that everyone sees that it is shared too.
  const parts = [t(`type.${type}`), ...SHARE_PARTS.filter((part) => choices[part] && (part !== 'map' || hasRoute)).map(nameOfPart)];
  return (
    <Card>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${t('share.what')}: ${[ends, ...parts].join(', ')}`}
        accessibilityState={{ expanded: isOpen }}
        onPress={() => setIsOpen(!isOpen)}
        hitSlop={space[3]}
        style={styles.head}
      >
        <View style={styles.title}>
          <Label>{t('share.what')}</Label>
          <View style={[styles.arrow, isOpen && styles.arrowUp]} />
        </View>
        <View style={styles.tags}>
          <View style={[styles.tag, !trims && styles.tagBad]}>
            <Body style={[styles.tagText, !trims && styles.tagTextBad]}>{ends}</Body>
          </View>
          {parts.map((part) => <View key={part} style={styles.tag}><Body style={styles.tagText}>{part}</Body></View>)}
        </View>
      </Pressable>
      {isOpen && (
        <>
          <Muted small>{t('share.whatText')}</Muted>
          <Switch title={t('share.trim')} on={trims} onChange={onTrims} disabled={disabled} />
          {trims ? (
            <>
              <Muted small>{t('share.trimText')}</Muted>
              <Distances chosen={metres} onChoose={onMetres} disabled={disabled} />
            </>
          ) : (
            <Body style={styles.warning} accessibilityLiveRegion="polite">{t('share.untrimmed')}</Body>
          )}
          <View>
            {SHARE_PARTS.filter((part) => (part !== 'elevation' || hasElevation) && (part !== 'description' || hasDescription)).map((part) => {
              const isLast = isLastFigure(choices, part);
              return (
                <View key={part} style={styles.part}>
                  <Switch
                    title={nameOfPart(part)} on={choices[part]} onChange={(on) => onChange(part, on)}
                    disabled={disabled || isLast}
                  />
                  {isLast && <Muted small>{t('share.last')}</Muted>}
                </View>
              );
            })}
          </View>
        </>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  head: { gap: space[3] },
  title: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[4] },
  arrow: {
    width: 10, height: 10, marginTop: -6, marginRight: 3, borderTopWidth: 2, borderRightWidth: 2, borderColor: colors.inkMuted,
    transform: [{ rotate: '135deg' }],
  },
  arrowUp: { marginTop: 6, transform: [{ rotate: '-45deg' }] },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tag: { paddingHorizontal: space[2], paddingVertical: space[1], borderWidth: 2, borderColor: colors.limeSoft, backgroundColor: colors.limeSoft },
  tagBad: { borderColor: colors.danger, backgroundColor: 'transparent' },
  tagText: { fontWeight: '800', fontSize: 13, lineHeight: 18, color: colors.limeText },
  tagTextBad: { color: colors.danger },
  part: { paddingVertical: space[2], borderTopWidth: 1, borderTopColor: colors.line },
  choices: { flexDirection: 'row', gap: space[1] },
  choice: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.lineStrong },
  chosen: { backgroundColor: colors.lime, borderColor: colors.lime },
  chosenText: { color: colors.onLime },
  warning: { fontSize: 13, lineHeight: 18, color: colors.danger },
});
