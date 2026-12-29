import { useEffect, useState } from 'react';
import { BackHandler, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { Language } from '../core/ports';
import { chooseLanguage } from '../platform/language';
import { store } from '../platform/recorder';
import { BUILD, PULL_REQUEST, VERSION } from '../version';
import { formatDate } from './format';
import { mapSetting, saveMapSetting } from './mapSetting';
import { Notice } from './Notice';
import { Card, Muted, Page } from './Page';
import { Switch } from './Switch';
import { Body, Label } from './Text';
import { colors, space } from './tokens';
import { useCloud } from './useCloud';

const LANGUAGES: Language[] = ['en', 'nl'];

function Languages({ onChoose }: { onChoose: (language: Language) => void }) {
  const { t, i18n } = useTranslation();
  return (
    <View style={styles.section}>
      <Label accessibilityRole="header">{t('settings.language')}</Label>
      <View style={styles.options} accessibilityRole="radiogroup" accessibilityLabel={t('settings.language')}>
        {LANGUAGES.map((language, i) => {
          const isChosen = i18n.language.startsWith(language);
          return (
            <Pressable
              key={language}
              accessibilityRole="radio"
              accessibilityLabel={t(`settings.languages.${language}`)}
              accessibilityLanguage={language}
              accessibilityState={{ checked: isChosen }}
              onPress={() => onChoose(language)}
              style={[styles.option, i > 0 && styles.next]}
            >
              <View style={[styles.dot, isChosen && styles.dotOn]} />
              <Body style={isChosen && styles.chosen}>{t(`settings.languages.${language}`)}</Body>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function Row({ title, status, onOpen }: { title: string; status: string; onOpen: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${status}`}
      onPress={onOpen}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <View style={styles.text}>
        <Label>{title}</Label>
        <Muted>{status}</Muted>
      </View>
      <View style={styles.arrow} />
    </Pressable>
  );
}

const dateOf = (at: number, language: string) => formatDate(at, -new Date(at).getTimezoneOffset(), language);

/** Null when they cannot be read. */
function readLabels() {
  try {
    return store.listLabels();
  } catch {
    return null;
  }
}

function ExportRow({ onOpen }: { onOpen: () => void }) {
  const { t, i18n } = useTranslation();
  const { lastBackupAt: at } = store.backupState();
  const last = at === null ? t('settings.noExport') : t('settings.lastExport', { date: dateOf(at, i18n.language) });
  return <Row title={t('backup.title')} status={last} onOpen={onOpen} />;
}

function LabelsRow({ onOpen }: { onOpen: () => void }) {
  const { t } = useTranslation();
  const labels = readLabels();
  const hidden = labels?.filter((info) => info.isHidden).length ?? 0;
  const count = labels === null ? '' : labels.length === 1 ? t('labels.totalOne') : t('labels.total', { count: labels.length });
  return <Row title={t('labels.title')} status={hidden === 0 ? count : t('labels.totalHidden', { labels: count, count: hidden })} onOpen={onOpen} />;
}

function CloudRow({ onOpen }: { onOpen: () => void }) {
  const { t, i18n } = useTranslation();
  const { state, waiting, lastAt } = useCloud();
  const status = () => {
    if (state === 'off') return t('cloud.off');
    if (state === 'closed') return t('cloud.closedRow');
    if (state === 'locked') return t('cloud.lockedRow');
    if (waiting > 0) return waiting === 1 ? t('cloud.waitingOne') : t('cloud.waiting', { count: waiting });
    return lastAt === null ? t('cloud.onNever') : t('cloud.on', { date: dateOf(lastAt, i18n.language) });
  };
  return <Row title={t('cloud.title')} status={status()} onOpen={onOpen} />;
}

function MapSwitch() {
  const { t } = useTranslation();
  const [on, setOn] = useState(mapSetting);
  const [failed, setFailed] = useState(false);

  function change(next: boolean): void {
    const isSaved = saveMapSetting(next);
    setFailed(!isSaved);
    if (isSaved) setOn(next);
  }

  return (
    <>
      <Card>
        <Switch strong title={t('route.show')} on={on} onChange={change} />
        <Muted small>{t('route.privacy')}</Muted>
        <Muted small>{t('route.privacyLive')}</Muted>
        <Muted small>{t('route.hint')}</Muted>
      </Card>
      {failed && <Notice error texts={[t('settings.saveFailed')]} />}
    </>
  );
}

type Props = { onBack: () => void; onLabels: () => void; onCloud: () => void; onExport: () => void; bottomInset: number };

export function SettingsScreen({ onBack, onLabels, onCloud, onExport, bottomInset }: Props) {
  const { t } = useTranslation();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack();
      return true;
    });
    return () => subscription.remove();
  }, [onBack]);

  return (
    <ScrollView contentContainerStyle={[styles.content, { paddingBottom: space[8] + bottomInset }]}>
      <Page title={t('settings.title')}>
        {failed && <Notice error texts={[t('settings.languageFailed')]} />}
        <Languages onChoose={(language) => setFailed(!chooseLanguage(language))} />
        <MapSwitch />
        <View style={styles.rows}>
          <LabelsRow onOpen={onLabels} />
          <CloudRow onOpen={onCloud} />
          <ExportRow onOpen={onExport} />
        </View>
        <Muted small>
          {PULL_REQUEST === null
            ? t('version.release', { version: VERSION, build: BUILD })
            : t('version.test', { version: VERSION, build: BUILD, pullRequest: PULL_REQUEST })}
        </Muted>
      </Page>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space[4], gap: space[6] },
  section: { gap: space[3] },
  rows: { gap: space[2] },
  options: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  option: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: space[3], paddingHorizontal: space[4] },
  next: { borderTopWidth: 1, borderTopColor: colors.line },
  dot: { width: 20, height: 20, borderWidth: 2, borderColor: colors.lineStrong, borderRadius: 10 },
  dotOn: { borderWidth: 6, borderColor: colors.lime },
  chosen: { fontWeight: '800' },
  row: {
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingHorizontal: space[4],
    paddingVertical: space[3],
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  pressed: { borderColor: colors.ink },
  text: { flex: 1, gap: space[1] },
  arrow: {
    width: 10,
    height: 10,
    borderTopWidth: 2,
    borderRightWidth: 2,
    borderColor: colors.inkMuted,
    transform: [{ rotate: '45deg' }],
  },
});
