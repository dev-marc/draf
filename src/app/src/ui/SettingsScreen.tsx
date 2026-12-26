import { useEffect, useState } from 'react';
import { BackHandler, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { Language } from '../core/ports';
import { chooseLanguage } from '../platform/language';
import { store } from '../platform/recorder';
import { BUILD, PULL_REQUEST, VERSION } from '../version';
import { formatDate } from './format';
import { Notice } from './Notice';
import { Muted, Page } from './Page';
import { Body, Label } from './Text';
import { colors, space } from './tokens';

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

function ExportRow({ onOpen }: { onOpen: () => void }) {
  const { t, i18n } = useTranslation();
  const { lastBackupAt: at } = store.backupState();
  const last = at === null
    ? t('settings.noExport')
    : t('settings.lastExport', { date: formatDate(at, -new Date(at).getTimezoneOffset(), i18n.language) });
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${t('backup.title')}, ${last}`}
      onPress={onOpen}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <View style={styles.text}>
        <Label>{t('backup.title')}</Label>
        <Muted>{last}</Muted>
      </View>
      <View style={styles.arrow} />
    </Pressable>
  );
}

type Props = { onBack: () => void; onExport: () => void; bottomInset: number };

export function SettingsScreen({ onBack, onExport, bottomInset }: Props) {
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
      <Page title={t('settings.title')} back={onBack}>
        {failed && <Notice error texts={[t('settings.languageFailed')]} />}
        <Languages onChoose={(language) => setFailed(!chooseLanguage(language))} />
        <ExportRow onOpen={onExport} />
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
