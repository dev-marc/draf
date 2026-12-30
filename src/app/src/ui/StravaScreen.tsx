import { useMemo, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { choose, rowsOf, type Choices } from '../core/strava/plan';
import { useScreenOn } from '../platform/screen';
import { Progress } from './BackupParts';
import { Button } from './Button';
import { CheckRow } from './Checkbox';
import { Dialog } from './Dialog';
import { formatMetres, formatScale } from './format';
import { useLabelName } from './labels';
import { Notice } from './Notice';
import { Card, Muted, Page } from './Page';
import { Body, Display, Label } from './Text';
import { colors, space } from './tokens';
import { neededFor, useStrava, type StravaStep } from './useStrava';

type Strava = ReturnType<typeof useStrava>;
type StepProps<N extends StravaStep['name']> = { step: Extract<StravaStep, { name: N }>; actions: Strava['actions'] };

const MB = 1024 * 1024;

const formatCount = formatMetres;
function formatSize(bytes: number, locale: string): string {
  const mb = Math.ceil(bytes / MB);
  return mb < 1024 ? `${mb} MB` : `${formatScale(Math.round((mb / 1024) * 10) / 10, locale)} GB`;
}

function Intro({ onExport, actions }: { onExport: () => void; actions: Strava['actions'] }) {
  const { t } = useTranslation();
  return (
    <>
      <View style={styles.beta}><Label style={styles.betaText}>{t('strava.beta')}</Label></View>
      <Body>{t('strava.intro')}</Body>
      <View style={styles.section}>
        <Label accessibilityRole="header">{t('strava.howTitle')}</Label>
        <Muted>{t('strava.how')}</Muted>
      </View>
      <View style={styles.hint}>
        <Label accessibilityRole="header">{t('strava.firstTitle')}</Label>
        <Body>{t('strava.first')}</Body>
        <Body>{t('strava.firstCloud')}</Body>
        <Button title={t('strava.toExport')} onPress={onExport} />
      </View>
      <Button title={t('strava.choose')} kind="primary" onPress={actions.pick} />
    </>
  );
}

function Opening({ step: { cancelling }, actions }: StepProps<'opening'>) {
  const { t } = useTranslation();
  return (
    <>
      <Card><Body accessibilityLiveRegion="polite">{t(cancelling ? 'strava.cancelling' : 'strava.opening')}</Body></Card>
      <Button title={t('strava.cancel')} disabled={cancelling} onPress={actions.cancel} />
    </>
  );
}

function Count({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.count} accessible accessibilityLabel={`${label} ${value}`}>
      <Body style={styles.countLabel}>{label}</Body>
      <Display size={28}>{value}</Display>
    </View>
  );
}

function List({ title, hint, children }: { title: string; hint: string; children: ReactNode[] }) {
  if (children.length === 0) return null;
  return (
    <View style={styles.section}>
      <Label accessibilityRole="header">{title}</Label>
      <Muted small>{hint}</Muted>
      <View style={styles.list}>{children}</View>
    </View>
  );
}

function Preview({ step, onCancel, actions }: StepProps<'preview'> & { onCancel: () => void }) {
  const { t, i18n } = useTranslation();
  const labelName = useLabelName();
  const { zip, found, off, confirming } = step;
  const rows = useMemo(() => rowsOf(found, off), [found, off]);
  const chosen = useMemo(() => choose(found, off), [found, off]);
  const needed = useMemo(() => neededFor(chosen, zip), [chosen, zip]);
  // Again after every choice: the runner may have made room.
  const free = zip.freeSpace();
  const number = (value: number) => formatCount(value, i18n.language);
  const photos = chosen.reduce((sum, { activity }) => sum + activity.photos.length, 0);
  const newGear = rows.gear.filter(({ key, isNew }) => isNew && !off.gear.has(key)).length;
  const newLabels = rows.labels.filter(({ key, isNew }) => isNew && !off.labels.has(key)).length;

  const toggle = (list: keyof Choices, key: string) => (on: boolean) => {
    const keys = new Set(off[list]);
    if (on) keys.delete(key);
    else keys.add(key);
    actions.choose(step, { ...off, [list]: keys });
  };
  const status = (isNew: boolean) => t(isNew ? 'strava.new' : 'strava.exists');
  const title = chosen.length === 1 ? t('strava.importOne') : t('strava.import', { count: chosen.length, number: number(chosen.length) });

  return (
    <>
      <Muted>{t('strava.nothingYet')}</Muted>
      <Card>
        <Count label={t('strava.willAdd')} value={number(chosen.length)} />
        <Count label={t('strava.photos')} value={number(photos)} />
        {found.before > 0 && <Count label={t('strava.before')} value={number(found.before)} />}
        {found.same > 0 && <Count label={t('strava.same')} value={number(found.same)} />}
        {found.unreadable > 0 && <Count label={t('strava.unreadableRows')} value={number(found.unreadable)} />}
        <Muted small>{t('strava.size', { needed: formatSize(needed, i18n.language), free: formatSize(free, i18n.language) })}</Muted>
      </Card>
      {found.activities.length === 0 && <Notice texts={[t('strava.nothingNew')]} />}
      <List title={t('strava.types')} hint={t('strava.typesHint')}>
        {rows.types.map(({ key, kind, isOffroad, type, count }) => (
          <CheckRow
            key={key} title={isOffroad ? `${kind}, offroad` : kind} detail={t('strava.becomes', { type: t(`type.${type}`) })} count={number(count)}
            checked={!off.types.has(key)} onChange={toggle('types', key)}
          />
        ))}
      </List>
      <List title={t('gear.title')} hint={t('strava.gearHint')}>
        {rows.gear.map(({ key, gear, isNew, count }) => (
          <CheckRow
            key={key} title={key} detail={`${t(`gear.kinds.${gear.kind}`)} · ${status(isNew)}`} count={number(count)}
            checked={!off.gear.has(key)} onChange={toggle('gear', key)}
          />
        ))}
      </List>
      {rows.gear.filter(({ key, gear, isNew }) => !isNew && gear.startKm > 0 && !off.gear.has(key)).map(({ key, gear }) => (
        <Notice key={key} texts={[t('strava.startKm', { name: key, km: number(gear.startKm) })]} />
      ))}
      <List title={t('labels.title')} hint={t('strava.labelsHint')}>
        {rows.labels.map(({ key, label, isNew, count }) => (
          <CheckRow
            key={key} title={labelName(label)} detail={status(isNew)} count={number(count)} checked={!off.labels.has(key)} onChange={toggle('labels', key)}
          />
        ))}
      </List>
      {needed > free && (
        <Notice error texts={[t('strava.noSpace', { needed: formatSize(needed, i18n.language), free: formatSize(free, i18n.language) })]} />
      )}
      <Button title={title} kind="primary" disabled={chosen.length === 0 || needed > free} onPress={() => actions.ask(step, true)} />
      <Button title={t('strava.cancel')} onPress={onCancel} />
      <Dialog visible={confirming} title={t('strava.confirmTitle', { title })} onCancel={() => actions.ask(step, false)} isForm>
        <Body>{t('strava.confirmWith', { photos: number(photos), gear: newGear, labels: newLabels })}</Body>
        <Body>{t('strava.confirmText')}</Body>
        <Button title={t('strava.confirm')} kind="primary" onPress={() => actions.start(step)} />
        <Button title={t('strava.cancel')} onPress={() => actions.ask(step, false)} />
      </Dialog>
    </>
  );
}

function Busy({ step: { done, total, cancelling }, actions }: StepProps<'busy'>) {
  const { t } = useTranslation();
  useScreenOn(true);
  return (
    <>
      <Progress text={t(cancelling ? 'strava.cancelling' : 'strava.importing')} done={done} total={total} />
      <Body>{t('strava.keepOpen')}</Body>
      <Button title={t('strava.stop')} disabled={cancelling} onPress={actions.cancel} />
      <Muted>{t('strava.stopHint')}</Muted>
    </>
  );
}

type DoneProps = Pick<StepProps<'done'>, 'step'> & { onExport: () => void; onClose: () => void };

function Done({ step: { result: { added, failed, failedPhotos }, skipped }, onExport, onClose }: DoneProps) {
  const { t, i18n } = useTranslation();
  const number = (value: number) => formatCount(value, i18n.language);
  return (
    <>
      <Card>
        <Display size={28} color={colors.limeText}>{t('strava.done')}</Display>
        <Count label={t('strava.added')} value={number(added)} />
        <Count label={t('strava.skipped')} value={number(skipped)} />
        <Count label={t('strava.failed')} value={number(failed)} />
      </Card>
      {failed > 0 && <Notice error texts={[failed === 1 ? t('strava.failedOne') : t('strava.failedText', { count: failed })]} />}
      {failedPhotos > 0 && <Notice error texts={[failedPhotos === 1 ? t('strava.failedPhoto') : t('strava.failedPhotos', { count: failedPhotos })]} />}
      {added > 0 && <Body>{t('strava.advice')}</Body>}
      <Button title={t('restore.toList')} kind="primary" onPress={onClose} />
      {added > 0 && <Button title={t('strava.toExport')} onPress={onExport} />}
    </>
  );
}

function Refused({ step: { code }, actions }: StepProps<'refused'>) {
  const { t } = useTranslation();
  const text = {
    notStrava: t('strava.notStrava'),
    language: t('strava.language'),
    unreadable: t('restore.unreadable'),
    noSpace: t('restore.noSpace'),
  }[code];
  return (
    <>
      <Notice error texts={[text]} />
      <Button title={t('restore.other')} kind="primary" onPress={actions.pick} />
    </>
  );
}

/** `onClose` goes to the activities. */
type Props = { onBack: () => void; onExport: () => void; onClose: () => void; bottomInset: number };

export function StravaScreen({ onBack, onExport, onClose, bottomInset }: Props) {
  const { t } = useTranslation();
  const { step, back, actions } = useStrava(onBack);

  function content(): ReactNode {
    switch (step.name) {
      case 'intro': return <Intro onExport={onExport} actions={actions} />;
      case 'opening': return <Opening step={step} actions={actions} />;
      case 'preview': return <Preview step={step} onCancel={back} actions={actions} />;
      case 'busy': return <Busy step={step} actions={actions} />;
      case 'done': return <Done step={step} onExport={onExport} onClose={onClose} />;
      case 'refused': return <Refused step={step} actions={actions} />;
    }
  }

  return (
    <ScrollView key={step.name} contentContainerStyle={[styles.content, { paddingBottom: space[8] + bottomInset }]}>
      <Page title={t(step.name === 'preview' ? 'strava.previewTitle' : 'strava.title')}>{content()}</Page>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space[4], gap: space[6] },
  section: { gap: space[3] },
  beta: { alignSelf: 'flex-start', paddingHorizontal: space[2], paddingVertical: space[1], backgroundColor: colors.limeSoft },
  betaText: { color: colors.limeText },
  hint: { gap: space[3], padding: space[4], borderWidth: 1, borderColor: colors.lime, backgroundColor: colors.surface },
  count: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space[3] },
  countLabel: { flexShrink: 1 },
  list: { backgroundColor: colors.surface, borderWidth: 1, borderBottomWidth: 0, borderColor: colors.line },
});
