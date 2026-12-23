import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  AppState,
  Easing,
  Pressable,
  StyleSheet,
  Vibration,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { HOLD_MS, holdProgress } from '../core/hold';
import { Body, Display, Label } from './Text';
import { colors, space } from './tokens';

const PRESS_VIBRATION_MS = 30;
const DONE_VIBRATION_MS = 400;

/** Not the wall clock: that can jump during the hold. */
const monotonicNow = (): number => Math.round(performance.now());

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReduced);
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => subscription.remove();
  }, []);
  return reduced;
}

type Props = {
  /** Held for the full time. */
  onStop: () => void;
  /** Activated with TalkBack or switch access, where holding is not practical. */
  onAccessibleStop: () => void;
};

export function StopButton({ onStop, onAccessibleStop }: Props) {
  const { t } = useTranslation();
  const reducedMotion = useReducedMotion();
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [fill] = useState(() => new Animated.Value(0));
  const pressedAt = useRef<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const reset = useCallback(() => {
    clearTimeout(timer.current);
    pressedAt.current = null;
    fill.stopAnimation();
    fill.setValue(0);
    setSecondsLeft(null);
  }, [fill]);

  // The hold must not continue in the background or after the button is gone.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', reset);
    return () => {
      subscription.remove();
      clearTimeout(timer.current);
    };
  }, [reset]);

  function tick() {
    if (pressedAt.current === null) return;
    const now = monotonicNow();
    if (holdProgress(pressedAt.current, now) >= 1) {
      reset();
      Vibration.vibrate(DONE_VIBRATION_MS);
      onStop();
      return;
    }
    const msLeft = HOLD_MS - (now - pressedAt.current);
    setSecondsLeft(Math.ceil(msLeft / 1000));
    timer.current = setTimeout(tick, msLeft % 1000 || 1000);
  }

  function press() {
    reset();
    pressedAt.current = monotonicNow();
    Vibration.vibrate(PRESS_VIBRATION_MS);
    if (!reducedMotion) {
      Animated.timing(fill, {
        toValue: 1,
        duration: HOLD_MS,
        easing: Easing.linear,
        useNativeDriver: true,
      }).start();
    }
    tick();
  }

  return (
    <View style={styles.wrapper}>
      {/* Above the button, so that Stop is exactly where Pauze was. */}
      <Body style={styles.hint}>
        {t('record.stopHint')}
      </Body>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('record.stop')}
        accessibilityHint={t('record.stopHint')}
        accessibilityActions={[{ name: 'activate', label: t('record.stop') }]}
        onAccessibilityAction={({ nativeEvent }) => {
          if (nativeEvent.actionName === 'activate') onAccessibleStop();
        }}
        onPressIn={press}
        onPressOut={reset}
        // Sliding off the button ends the hold at once.
        pressRetentionOffset={0}
        style={styles.button}
      >
        <Animated.View style={[styles.fill, { transform: [{ scaleX: fill }] }]} />
        {reducedMotion && secondsLeft !== null ? (
          <Display size={40} style={styles.count}>
            {secondsLeft}
          </Display>
        ) : (
          <Label style={styles.label}>{t('record.stop')}</Label>
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: space[2] },
  button: {
    // Same box as a large Button, so that the height also matches with large text.
    minHeight: 80,
    paddingHorizontal: space[6],
    paddingVertical: space[2],
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.danger,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  // Half transparent, so that the white label stays readable on it.
  fill: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.danger,
    opacity: 0.45,
    transformOrigin: 'left',
  },
  label: { fontSize: 20, lineHeight: 24 },
  count: { alignSelf: 'center' },
  hint: { textAlign: 'center', color: colors.inkMuted },
});
