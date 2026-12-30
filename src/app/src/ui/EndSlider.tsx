import { useRef } from 'react';
import { StyleSheet, View, type GestureResponderEvent } from 'react-native';
import Svg, { Line } from 'react-native-svg';
import { colors } from './tokens';

const THUMB = 28;
const DOT = 4;

type Props = {
  label: string;
  /** What a screen reader says. */
  text: string;
  /** From 0 to 1. */
  value: number;
  onSlide: (value: number) => void;
  /** The finger is gone. */
  onRelease: (value: number) => void;
  /** Steps of a screen reader. */
  onStep: (direction: 1 | -1) => void;
};

/** What stays is a thick line, and what goes a dotted one. */
export function EndSlider({ label, text, value, onSlide, onRelease, onStep }: Props) {
  const width = useRef(0);
  /** Left side of the line on the screen, found when the finger comes down. */
  const left = useRef(0);
  const last = useRef(value);

  function slide({ nativeEvent: { pageX } }: GestureResponderEvent): void {
    if (width.current <= 0) return;
    last.current = Math.min(1, Math.max(0, (pageX - left.current) / width.current));
    onSlide(last.current);
  }

  return (
    <View
      accessible accessibilityRole="adjustable" accessibilityLabel={label} accessibilityValue={{ text }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={({ nativeEvent: { actionName } }) => onStep(actionName === 'increment' ? 1 : -1)}
      style={styles.area}
      onLayout={({ nativeEvent }) => { width.current = nativeEvent.layout.width - THUMB; }}
      onStartShouldSetResponder={() => true}
      onResponderGrant={(event) => {
        last.current = value;
        left.current = event.nativeEvent.pageX - event.nativeEvent.locationX + THUMB / 2;
        slide(event);
        // The page must not scroll with the same movement.
        return true;
      }}
      onResponderMove={slide}
      onResponderTerminationRequest={() => false}
      onResponderRelease={() => onRelease(last.current)}
      onResponderTerminate={() => onRelease(last.current)}
    >
      {/* Without touches of their own, so that locationX is always that of the whole area. */}
      <View style={styles.line} pointerEvents="none">
        {/* Drawn: Android does not reliably make a dotted border on one side. */}
        <Svg style={StyleSheet.absoluteFill}>
          <Line x1="0" y1="24" x2="100%" y2="24" stroke={colors.danger} strokeWidth={DOT} strokeLinecap="round" strokeDasharray={[0.1, 2 * DOT]} />
        </Svg>
        <View style={[styles.kept, { width: `${value * 100}%` }]} />
        <View testID="thumb" style={[styles.thumb, { left: `${value * 100}%` }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  area: { height: 48, paddingHorizontal: THUMB / 2 },
  line: { flex: 1 },
  kept: { position: 'absolute', left: 0, top: 20, height: 8, backgroundColor: colors.lime },
  thumb: {
    position: 'absolute', top: 24 - THUMB / 2, width: THUMB, height: THUMB, marginLeft: -THUMB / 2, borderRadius: THUMB / 2,
    backgroundColor: colors.ink, borderWidth: 4, borderColor: colors.bg, outlineWidth: 2, outlineColor: colors.ink, outlineStyle: 'solid',
  },
});
