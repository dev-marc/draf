import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { totalOf, type GearInfo } from '../core/gear';
import { cloud } from '../platform/cloud';
import { store } from '../platform/recorder';
import { Button } from './Button';
import { loadGear, useGearFigures, useGearName } from './gear';
import { GearForm } from './GearForm';
import { GearIcon } from './Icon';
import { Notice } from './Notice';
import { Muted, Page } from './Page';
import { Arrow } from './Row';
import { SwitchTrack } from './Switch';
import { Body, Display, Label } from './Text';
import { colors, space } from './tokens';
import { useBack } from './useBack';

/** With the kilometres, as in Statistics. */
function Totals({ gear, onOpen }: { gear: GearInfo; onOpen: () => void }) {
  const { t } = useTranslation();
  const name = useGearName()(gear);
  const { total, about } = useGearFigures()(gear);
  const kind = gear.name === null ? null : t(`gear.kinds.${gear.kind}`);
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={[name, kind, total, about].filter(Boolean).join(', ')} onPress={onOpen}
      style={({ pressed }) => [styles.card, styles.totals, pressed && styles.pressed]}
    >
      <GearIcon kind={gear.kind} color={colors.limeText} size={36} />
      <View style={styles.text}>
        <Label>{name}</Label>
        {kind && <Muted small>{kind}</Muted>}
        <Display size={28} style={styles.total}>{total}</Display>
        <Muted small>{about}</Muted>
      </View>
      <Arrow />
    </Pressable>
  );
}

/** With a switch, as in the settings. */
function Shown({ gear, onOpen, onHide }: { gear: GearInfo; onOpen: () => void; onHide: (isHidden: boolean) => void }) {
  const { t } = useTranslation();
  const { kind, isHidden } = gear;
  const name = useGearName()(gear);
  const about = gear.name === null ? null : t(`gear.kinds.${kind}`);
  return (
    <View style={styles.card}>
      <Pressable
        accessibilityRole="button" accessibilityLabel={about ? `${name}, ${about}` : name} accessibilityHint={t('gear.change')} onPress={onOpen}
        style={styles.open}
      >
        <GearIcon kind={kind} color={isHidden ? colors.inkMuted : colors.limeText} size={28} />
        <View style={styles.text}>
          <Body style={[styles.name, isHidden && styles.hidden]}>{name}</Body>
          {about && <Muted small>{about}</Muted>}
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="switch" accessibilityLabel={t('gear.show', { name })} accessibilityState={{ checked: !isHidden }}
        onPress={() => onHide(!isHidden)} style={styles.switch}
      >
        <SwitchTrack on={!isHidden} />
      </Pressable>
    </View>
  );
}

type Props = {
  /** `statistics` has the kilometres of what is not hidden. `settings` has all gear, and hides it. */
  place: 'statistics' | 'settings';
  onBack: () => void;
  bottomInset: number;
};

export function GearScreen({ place, onBack, bottomInset }: Props) {
  const { t } = useTranslation();
  const [all, setAll] = useState(loadGear);
  const [form, setForm] = useState<{ gear: GearInfo | null } | null>(null);
  const [failed, setFailed] = useState(false);
  const inSettings = place === 'settings';
  const shown = inSettings ? all : all && all.filter(({ isHidden }) => !isHidden).sort((a, b) => totalOf(b) - totalOf(a));
  useBack(onBack);

  function reload(): void {
    setForm(null);
    setFailed(false);
    setAll(loadGear());
  }

  function hide({ id }: GearInfo, isHidden: boolean): void {
    try {
      store.setGearHidden(id, isHidden, Date.now());
    } catch {
      return setFailed(true);
    }
    reload();
    cloud.refresh();
  }

  return (
    <ScrollView contentContainerStyle={[styles.content, { paddingBottom: space[8] + bottomInset }]}>
      <Page title={t('gear.title')}>
        {(failed || all === null) && <Notice error texts={[t(all === null ? 'gear.readFailed' : 'settings.saveFailed')]} />}
        {all?.length === 0 ? <Muted>{t('gear.empty')}</Muted>
          : inSettings ? <Muted>{t('gear.intro')}</Muted>
          : shown?.length === 0 && <Muted>{t('gear.allHidden')}</Muted>}
        {shown !== null && shown.length > 0 && (
          <View style={styles.rows}>
            {shown.map((gear) => (inSettings
              ? <Shown key={gear.id} gear={gear} onOpen={() => setForm({ gear })} onHide={(isHidden) => hide(gear, isHidden)} />
              : <Totals key={gear.id} gear={gear} onOpen={() => setForm({ gear })} />))}
          </View>
        )}
        <Button title={t('gear.add')} kind={inSettings ? 'secondary' : 'primary'} onPress={() => setForm({ gear: null })} />
      </Page>
      {form && <GearForm gear={form.gear} onSaved={reload} onDeleted={reload} onClose={() => setForm(null)} />}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space[4], gap: space[6] },
  rows: { gap: space[2] },
  card: { minHeight: 64, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  totals: { gap: space[3], padding: space[4] },
  pressed: { borderColor: colors.ink },
  text: { flex: 1 },
  total: { color: colors.limeText, marginVertical: space[1] },
  open: { flex: 1, minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: space[3], paddingLeft: space[4], paddingVertical: space[2] },
  name: { fontWeight: '800' },
  hidden: { color: colors.inkMuted },
  switch: { minWidth: 68, minHeight: 64, alignItems: 'center', justifyContent: 'center' },
});
