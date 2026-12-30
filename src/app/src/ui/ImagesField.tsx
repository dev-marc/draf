import { useEffect, useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { MAX_IMAGES } from '../core/images';
import { cloud } from '../platform/cloud';
import { deleteImages, imageUri, pickImages, type AddedImages } from '../platform/images';
import { Button } from './Button';
import { Icon } from './Icon';
import { Notice } from './Notice';
import { Muted } from './Page';
import { Label } from './Text';
import { colors, space } from './tokens';

function hasCloud(): boolean {
  try {
    const { state } = cloud.status();
    return state === 'on' || state === 'locked';
  } catch {
    return false;
  }
}

export type EditedImages = {
  images: string[];
  /** The smaller copies are being made. */
  isAdding: boolean;
  problem: AddedImages['problem'];
  add: () => void;
  remove: (name: string) => void;
  /** After saving: deletes the files that are no longer used. */
  keep: () => void;
};

/** The images in the edit window. The new files are deleted when the window closes without saving. */
export function useImages(before: readonly string[]): EditedImages {
  const [images, setImages] = useState<string[]>([...before]);
  const [isAdding, setIsAdding] = useState(false);
  const [problem, setProblem] = useState<AddedImages['problem']>(null);
  /** Files that nothing refers to unless the runner saves. Null after the window closed. */
  const drafts = useRef<Set<string> | null>(new Set());

  useEffect(() => {
    drafts.current ??= new Set();
    return () => {
      deleteImages(drafts.current ?? []);
      drafts.current = null;
    };
  }, []);

  async function add(): Promise<void> {
    // A second tap is refused by the picker itself. Nothing here waits for it: it may never answer when Android closes its screen.
    setProblem(null);
    const added = await pickImages(MAX_IMAGES - images.length, () => setIsAdding(true));
    if (!added) return;
    // Android can close the window while the picker is open.
    if (!drafts.current) return deleteImages(added.names);
    for (const name of added.names) drafts.current.add(name);
    setImages((now) => [...now, ...added.names].slice(0, MAX_IMAGES));
    setProblem(added.problem);
    setIsAdding(false);
  }

  return {
    images, isAdding, problem,
    add: () => void add(),
    remove: (name) => {
      setProblem(null);
      setImages((now) => now.filter((other) => other !== name));
    },
    keep: () => {
      deleteImages([...before, ...(drafts.current ?? [])].filter((name) => !images.includes(name)));
      drafts.current?.clear();
    },
  };
}

export function ImagesField({ edited: { images, isAdding, problem, add, remove } }: { edited: EditedImages }) {
  const { t } = useTranslation();
  const [showsCloud] = useState(hasCloud);
  return (
    <View style={styles.field}>
      <View style={styles.head}>
        <Label>{t('images.title')}</Label>
        <Muted small>{`${images.length} / ${MAX_IMAGES}`}</Muted>
      </View>
      {images.length > 0 && (
        <View style={styles.images}>
          {images.map((name, i) => (
            <View key={name}>
              <Image
                source={{ uri: imageUri(name) }} style={styles.image}
                accessible accessibilityRole="image" accessibilityLabel={t('images.one', { n: i + 1, count: images.length })}
              />
              <Pressable
                accessibilityRole="button" accessibilityLabel={t('images.remove', { n: i + 1 })} onPress={() => remove(name)}
                style={({ pressed }) => [styles.remove, pressed && styles.pressed]}
              >
                <View style={styles.cross}><Icon name="cross" color={colors.ink} size={20} /></View>
              </Pressable>
            </View>
          ))}
        </View>
      )}
      {images.length < MAX_IMAGES && <Button title={t(isAdding ? 'images.adding' : 'images.add')} disabled={isAdding} onPress={add} />}
      {problem && <Notice error texts={[t(problem === 'full' ? 'images.full' : 'images.unreadable')]} />}
      {showsCloud && <NotInCloud />}
    </View>
  );
}

/** That images are not in the cloud backup. */
export function NotInCloud() {
  const { t } = useTranslation();
  return <View style={styles.note}><Muted small>{t('images.notInCloud')}</Muted></View>;
}

const SIZE = 84;
const styles = StyleSheet.create({
  field: { gap: space[2] },
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' },
  images: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  image: { width: SIZE, height: SIZE, backgroundColor: colors.surfaceRaised },
  // Large enough for a finger. Only the corner is covered.
  remove: { position: 'absolute', top: 0, right: 0, width: 48, height: 48, alignItems: 'flex-end' },
  pressed: { opacity: 0.6 },
  cross: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg },
  note: { paddingLeft: space[3], paddingVertical: space[1], borderLeftWidth: 4, borderLeftColor: colors.lime },
});
