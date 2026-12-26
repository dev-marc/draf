import { useEffect, useRef, useState } from 'react';
import { Linking, ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { onAppActive } from '../platform/appState';
import { askFor, isRight, PHONE_SETTINGS, type PhoneSetting } from '../platform/permissions';
import { Button } from './Button';
import { Muted } from './Page';
import { Body, Display, Label } from './Text';
import { colors, skew, space } from './tokens';

/** Explains one phone setting, and shows whether it is right. */
function Step({ setting, onNext }: { setting: PhoneSetting; onNext: () => void }) {
  const { t } = useTranslation();
  const [right, setRight] = useState(false);
  /** The runner had a chance to change the setting. */
  const [tried, setTried] = useState(false);
  const acted = useRef(false);
  const lastCheck = useRef(0);

  /** Changes the screen only when the result is known, and only for the newest check. */
  async function check() {
    const number = ++lastCheck.current;
    let result = false;
    try {
      result = await isRight(setting);
    } catch {
      // Not known, so not right.
    }
    if (number !== lastCheck.current) return;
    setRight(result);
    setTried(acted.current);
  }

  useEffect(() => {
    void check();
    return onAppActive(() => void check());
  }, []);

  async function openSettings() {
    acted.current = true;
    try {
      await Linking.openSettings();
    } catch {
      setTried(true);
    }
  }

  async function change() {
    if (setting === 'battery') return openSettings();
    try {
      await askFor(setting);
    } catch {
      // The check below shows that the setting is not right.
    }
    acted.current = true;
    await check();
  }

  return (
    <>
      <Display size={36} accessibilityRole="header" style={styles.title}>
        {t(`onboarding.${setting}.title`)}
      </Display>
      <Body>{t(`onboarding.${setting}.why`)}</Body>
      {setting !== 'notifications' && <Body>{t(`onboarding.${setting}.how`)}</Body>}
      <View accessibilityLiveRegion="polite">
        {right ? (
          <View style={[styles.card, styles.right]}>
            <Body>
              <Body style={styles.check}>✓</Body> {t(`onboarding.${setting}.right`)}
            </Body>
          </View>
        ) : (
          tried && (
            <View style={[styles.card, styles.wrong]}>
              <Body>{t(`onboarding.${setting}.wrong`)}</Body>
              <Muted>{t(`onboarding.${setting}.fix`)}</Muted>
            </View>
          )
        )}
      </View>
      <View style={styles.actions}>
        {right ? (
          <Button title={t('onboarding.continue')} kind="primary" large onPress={onNext} />
        ) : tried ? (
          <>
            <Button title={t('permission.settings')} kind="primary" large onPress={() => void openSettings()} />
            <Button title={t('onboarding.anyway')} onPress={onNext} />
          </>
        ) : (
          <Button title={t(`onboarding.${setting}.change`)} kind="primary" large onPress={() => void change()} />
        )}
      </View>
    </>
  );
}

/** Only an explanation: there is nothing to set up. */
function ExportStep({ onNext }: { onNext: () => void }) {
  const { t } = useTranslation();
  return (
    <>
      <Display size={36} accessibilityRole="header" style={styles.title}>
        {t('onboarding.export.title')}
      </Display>
      <Body>{t('onboarding.export.why')}</Body>
      <View style={[styles.card, styles.right]}>
        <Label>{t('onboarding.export.remember')}</Label>
        <Body>{t('onboarding.export.how')}</Body>
      </View>
      <Muted>{t('onboarding.export.where')}</Muted>
      <View style={styles.actions}>
        <Button title={t('onboarding.export.done')} kind="primary" large onPress={onNext} />
      </View>
    </>
  );
}

const STEPS = [...PHONE_SETTINGS, 'export'] as const;

/** Sets up the phone on a new install. The runner can leave at any time. */
export function Onboarding({ onClose, bottomInset }: { onClose: () => void; bottomInset: number }) {
  const { t } = useTranslation();
  const [index, setIndex] = useState(0);
  const step = STEPS[index]!;
  const total = STEPS.length;
  const next = () => (index + 1 < total ? setIndex(index + 1) : onClose());

  return (
    <ScrollView contentContainerStyle={[styles.content, { paddingBottom: space[4] + bottomInset }]}>
      <View style={styles.top}>
        <Label style={styles.step} accessibilityLiveRegion="polite">
          {t('onboarding.step', { step: index + 1, total })}
        </Label>
        <Button title={t('onboarding.skip')} onPress={onClose} />
      </View>
      <View style={styles.bars}>
        {STEPS.map((name, i) => (
          <View key={name} style={[styles.bar, i <= index && styles.barOn]} />
        ))}
      </View>
      {step === 'export' ? <ExportStep onNext={next} /> : <Step key={step} setting={step} onNext={next} />}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, gap: space[4], padding: space[4] },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[4] },
  step: { flexShrink: 1, color: colors.inkMuted },
  bars: { flexDirection: 'row', gap: space[2] },
  bar: { flex: 1, height: 4, backgroundColor: colors.line, transform: [{ skewX: skew.bar }] },
  barOn: { backgroundColor: colors.lime },
  title: { marginTop: space[6] },
  card: { gap: space[3], padding: space[4], backgroundColor: colors.surface },
  right: { borderWidth: 1, borderColor: colors.lime },
  wrong: { borderWidth: 2, borderColor: colors.danger },
  check: { color: colors.limeText },
  actions: { gap: space[3], marginTop: 'auto' },
});
