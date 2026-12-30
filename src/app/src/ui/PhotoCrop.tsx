import { useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import Svg from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import type { Frame } from '../core/imageLayout';
import { dragCrop, placeCropped, spareOf, type Crop } from '../core/images';
import { IMAGE, type Box, type ImageRoute as Route, type Place } from '../core/shareImage';
import { imageUri } from '../platform/images';
import { LineOnPhoto } from './ImageRoute';
import { Muted } from './Page';
import { Label } from './Text';
import { colors, space } from './tokens';

const percent = (part: number, of: number): `${number}%` => `${(100 * part) / of}%`;

type Props = { uri: string; size: Box; frame: Frame; route: Route | null; crop: Crop; onCrop: (crop: Crop) => void };

/** On the preview, in the place of the image of the runner. The finger moves the image below the route. */
export function PhotoCrop({ uri, size, frame, route, crop, onCrop }: Props) {
  /** While dragging. */
  const [moved, setMoved] = useState<Crop | null>(null);
  const start = useRef<Place>({ x: 0, y: 0 });
  /** Of the preview on the screen. */
  const width = useRef(0);
  const at = placeCropped(size, frame, moved ?? crop);
  const spare = spareOf(size, frame);

  function drag({ nativeEvent: { pageX, pageY } }: GestureResponderEvent): Crop {
    const scale = width.current > 0 ? frame.width / width.current : 0;
    return dragCrop(size, frame, crop, { x: (pageX - start.current.x) * scale, y: (pageY - start.current.y) * scale });
  }

  function end(event: GestureResponderEvent): void {
    const next = drag(event);
    // Not after a tap: the image would be made again for nothing.
    if (next.x !== crop.x || next.y !== crop.y) onCrop(next);
    setMoved(null);
  }

  return (
    <View
      testID="crop" importantForAccessibility="no-hide-descendants"
      style={[styles.crop, { top: percent(frame.y, IMAGE.height), left: percent(frame.x, IMAGE.width), width: percent(frame.width, IMAGE.width), height: percent(frame.height, IMAGE.height) }]}
      onLayout={({ nativeEvent }) => { width.current = nativeEvent.layout.width; }}
      onStartShouldSetResponder={({ nativeEvent: { pageX, pageY } }) => {
        start.current = { x: pageX, y: pageY };
        // At once, because the page would otherwise scroll with the same movement.
        return spare.y;
      }}
      // To the side only. The page still scrolls when the finger goes up or down.
      onMoveShouldSetResponder={({ nativeEvent: { pageX, pageY } }) =>
        spare.x && Math.abs(pageX - start.current.x) > Math.abs(pageY - start.current.y)}
      onResponderMove={(event) => setMoved(drag(event))}
      onResponderTerminationRequest={() => false}
      onResponderRelease={end}
      onResponderTerminate={() => setMoved(null)}
    >
      <Image
        source={{ uri }} fadeDuration={0} resizeMode="stretch"
        style={[styles.image, { left: percent(at.x, frame.width), top: percent(at.y, frame.height), width: percent(at.width, frame.width), height: percent(at.height, frame.height) }]}
      />
      {route && (
        <Svg style={StyleSheet.absoluteFill} viewBox={`0 0 ${frame.width} ${frame.height}`} pointerEvents="none">
          <LineOnPhoto route={route} />
        </Svg>
      )}
    </View>
  );
}

/** Below the list of styles: which image is used. */
export function PhotoPicker({ images, chosen, onChoose }: { images: string[]; chosen: string; onChoose: (name: string) => void }) {
  const { t } = useTranslation();
  return (
    <View style={styles.picker}>
      <Label importantForAccessibility="no">{t('image.photo')}</Label>
      <View style={styles.photos} accessibilityRole="radiogroup" accessibilityLabel={t('image.photo')}>
        {images.map((name, i) => {
          const isChosen = name === chosen;
          return (
            <Pressable
              key={name} accessibilityRole="radio" accessibilityState={{ checked: isChosen }}
              accessibilityLabel={t('images.one', { n: i + 1, count: images.length })} onPress={() => onChoose(name)}
              style={[styles.photo, isChosen && styles.chosen]}
            >
              <Image source={{ uri: imageUri(name) }} style={styles.thumb} />
            </Pressable>
          );
        })}
      </View>
      <Muted small>{t('image.drag')}</Muted>
    </View>
  );
}

const styles = StyleSheet.create({
  crop: { position: 'absolute', overflow: 'hidden', backgroundColor: colors.bg },
  image: { position: 'absolute' },
  picker: { gap: space[2] },
  photos: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  photo: { width: 58, height: 58, borderWidth: 2, borderColor: colors.lineStrong },
  chosen: { borderWidth: 4, borderColor: colors.lime },
  thumb: { flex: 1 },
});
