import { useRef, useState, type ReactNode } from 'react';
import { Image, ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { imageUri } from '../platform/images';
import { colors, space } from './tokens';

/** Of the map, and of everything in its place. */
export const FRAME_RATIO = 300 / 236;

type Props = { images: string[]; /** The map or what is there without it. */ first: ReactNode; page: number; onPage: (page: number) => void };

/** Swipes from the map to the images. The dots are not for screen readers: those hear the number of each image. */
export function ImageSlides({ images, first, page, onPage }: Props) {
  const { t } = useTranslation();
  /** Not known until Android placed it. The map must not begin at another size. */
  const [width, setWidth] = useState(0);
  const last = useRef(page);
  const count = images.length + 1;

  function scrolled(x: number): void {
    const now = Math.min(count - 1, Math.max(0, Math.round(x / width)));
    if (now === last.current) return;
    last.current = now;
    onPage(now);
  }

  const slide = { width, aspectRatio: FRAME_RATIO };
  return (
    <View style={styles.slides}>
      <View style={styles.space} onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}>
        {width > 0 && (
          <ScrollView
            horizontal pagingEnabled showsHorizontalScrollIndicator={false} scrollEventThrottle={16}
            onScroll={({ nativeEvent }) => scrolled(nativeEvent.contentOffset.x)}
          >
            <View style={slide}>{first}</View>
            {images.map((name, i) => (
              <Image
                key={name} source={{ uri: imageUri(name) }} resizeMode="contain" style={[styles.image, slide]}
                accessible accessibilityRole="image" accessibilityLabel={t('images.one', { n: i + 1, count: images.length })}
              />
            ))}
          </ScrollView>
        )}
      </View>
      <View style={styles.dots} importantForAccessibility="no-hide-descendants">
        {Array.from({ length: count }, (_, i) => <View key={i} style={[styles.dot, i === page && styles.here]} />)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  slides: { gap: space[3] },
  space: { aspectRatio: FRAME_RATIO },
  image: { backgroundColor: colors.bg },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: space[2] },
  dot: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.lineStrong },
  here: { backgroundColor: colors.lime },
});
