import { uuid } from 'expo';
import { Directory, File, FileMode, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { MAX_IMAGE_SIDE } from '../core/images';
import type { ImageStore } from '../core/ports';

/** Of the smaller copy. About 0.5 MB for a photo. */
const QUALITY = 0.8;
const MB = 1024 * 1024;
/** Less than this left after a failure means that the storage is full. */
const MARGIN = 5 * MB;

/** Private to the app, and never in a backup of Android. */
const imageFolder = (): Directory => new Directory(Paths.document, 'images');
/** Where the packages leave their copies. Those of the picker still have the place and time of the photo. */
const LEFTOVERS = ['ImagePicker', 'ImageManipulator'];

export const imageUri = (name: string): string => new File(imageFolder(), name).uri;

function newImage(): File {
  const folder = imageFolder();
  folder.create({ intermediates: true, idempotent: true });
  return new File(folder, `${uuid.v4()}.jpg`);
}

function remove(file: File): void {
  try {
    file.delete();
  } catch {
    // Cleaned up at the next start.
  }
}

/** Moves an unpacked image to the others, and returns its new name. Throws when it is not a complete JPEG:
 * the package that makes it does not report that it was cut off by full storage. */
export async function storeImage(file: File): Promise<string> {
  const handle = file.open(FileMode.ReadOnly);
  try {
    const isMarker = (code: number) => {
      const [first, second] = handle.readBytesSync(2);
      return first === 0xff && second === code;
    };
    if (file.size < 4 || !isMarker(0xd8)) throw new Error('no_jpeg');
    handle.offset = file.size - 2;
    if (!isMarker(0xd9)) throw new Error('cut_off');
  } finally {
    handle.close();
  }
  const stored = newImage();
  const { name } = stored;
  // Not `file` itself: that would follow along to the new place, where the caller could delete it.
  await new File(file.uri).move(stored);
  return name;
}

/** Does nothing when the image is gone. */
export async function copyImage(name: string, to: File): Promise<void> {
  const image = new File(imageFolder(), name);
  if (image.exists) await image.copy(to);
}

export function deleteImages(names: Iterable<string>): void {
  for (const name of names) remove(new File(imageFolder(), name));
}

/** Deletes what is left when the app was closed halfway. Never while an activity is being edited. */
export function cleanUpImages(store: Pick<ImageStore, 'allImages'>): void {
  cleanUpLeftovers();
  try {
    const folder = imageFolder();
    if (!folder.exists) return;
    const used = new Set(store.allImages());
    for (const entry of folder.list()) if (entry instanceof File && !used.has(entry.name)) remove(entry);
  } catch {
    // The next start tries again.
  }
}

export function cleanUpLeftovers(): void {
  for (const name of LEFTOVERS) {
    try {
      const folder = new Directory(Paths.cache, name);
      if (folder.exists) folder.delete();
    } catch {
      // Only copies in the cache: the next time tries again.
    }
  }
}

/** Stores a smaller, upright copy. It has only the pixels, so not the place and time in the original. */
export async function shrinkImage(uri: string): Promise<string> {
  const context = ImageManipulator.manipulate(uri, { maxWidth: MAX_IMAGE_SIDE, maxHeight: MAX_IMAGE_SIDE });
  const image = await context.renderAsync();
  try {
    const { uri: made } = await image.saveAsync({ compress: QUALITY, format: SaveFormat.JPEG });
    return await storeImage(new File(made));
  } finally {
    // Otherwise the pixels stay in memory until the garbage collector comes by.
    image.release();
    context.release();
  }
}

/** The names of the stored images, and why some are missing. */
export type AddedImages = { names: string[]; problem: 'unreadable' | 'full' | null };

/**
 * Opens the photo picker of Android, which gives Draf only what the runner chooses. `onChosen` tells that it closed and the work begins.
 * Returns null when the runner cancels.
 */
export async function pickImages(most: number, onChosen: () => void): Promise<AddedImages | null> {
  let picked: ImagePicker.ImagePickerResult;
  try {
    picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: most, orderedSelection: true, quality: 1, exif: false,
    });
  } catch {
    // It also makes copies, so the storage can be full here too.
    cleanUpLeftovers();
    return { names: [], problem: reason() };
  }
  if (picked.canceled) return null;
  onChosen();
  const names: string[] = [];
  let problem: AddedImages['problem'] = null;
  // One at a time: a photo takes a lot of memory.
  for (const { uri } of picked.assets.slice(0, most)) {
    try {
      names.push(await shrinkImage(uri));
    } catch {
      problem = reason();
    }
  }
  cleanUpLeftovers();
  return { names, problem };
}

const reason = (): 'unreadable' | 'full' => (Paths.availableDiskSpace < MARGIN ? 'full' : 'unreadable');
