import { Directory, File, FileMode, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { listContents, unzip, unzipWithPassword, zip as zipFiles, zipWithPassword } from 'react-native-zip-archive';
import { BackupError, freeFileName } from '../core/backup';
import { MAX_IMAGE_BYTES } from '../core/images';
import type { ZipImages, ZipReader, ZipWriter } from '../core/ports';
import { copyImage, storeImage } from './images';
import { shareFolder } from './share';

const ZIP = 'application/zip';
const MB = 1024 * 1024;
/** Less than this left after a failure means that the storage is full. */
const MARGIN = 5 * MB;

/** Holds readable run data for a short time. Private to the app. */
const workFolder = (): Directory => new Directory(Paths.cache, 'backup');
const newZip = (folder: Directory): File => new File(folder, 'new.zip');

let lastWork: Promise<unknown> = Promise.resolve();

/**
 * Runs work on the files one job at a time: a backup can still be running when Android creates the screen
 * again. Never wait for a picker or the share menu in here: they may not answer when their screen is gone.
 */
export function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const mine = lastWork.then(work);
  lastWork = mine.catch(() => {});
  return mine;
}

/** Also removes what is left when the app was closed halfway. */
export function cleanUpBackups(): void {
  try {
    const folder = workFolder();
    if (folder.exists) folder.delete();
  } catch {
    // The next start or backup tries again.
  }
}

function emptyWorkFolder(): Directory {
  const folder = workFolder();
  if (folder.exists) folder.delete();
  folder.create({ intermediates: true });
  return folder;
}

function remove(file: File): void {
  if (file.exists) file.delete();
}

const errorCode = (error: unknown): unknown =>
  typeof error === 'object' && error !== null && 'code' in error ? error.code : null;

/**
 * Lets `write` fill a zip in the work folder. Leaves no loose files behind. Without a password the zip itself is
 * readable too, so it must be shared or discarded.
 */
export async function createZip<T>(
  password: string | null,
  write: (zip: ZipWriter) => Promise<T>,
): Promise<{ zip: File; result: T }> {
  const folder = emptyWorkFolder();
  try {
    const target = newZip(folder);
    const result = await write({
      async add(contents) {
        const files = contents.map((content) => new File(folder, content.name));
        try {
          for (const [i, file] of files.entries()) {
            const content = contents[i]!;
            if ('image' in content) await copyImage(content.image, file);
            else await file.write(content.content);
          }
          // An image that is gone must not stop every export.
          const uris = files.filter((file) => file.exists).map((file) => file.uri);
          if (password === null) await zipFiles(uris, target.uri);
          else await zipWithPassword(uris, target.uri, password, 'AES-256');
        } finally {
          files.forEach(remove);
        }
      },
    });
    return { zip: target, result };
  } catch (error) {
    cleanUpBackups();
    throw error;
  }
}

/** Moves the zip to the share folder, which is cleaned up later. Returns the zip in its new place. */
export async function releaseZip(zip: File, name: string): Promise<File> {
  const share = shareFolder();
  share.create({ intermediates: true, idempotent: true });
  // An app may still be reading a zip that was shared just now.
  const released = new File(share, freeFileName(name, share.list().map((entry) => entry.name)));
  await zip.move(released);
  return new File(released.uri);
}

/**
 * After sharing failed: moves the zip back to the work folder, which is emptied when the runner leaves the page and
 * when the app starts. Throws when that is impossible; the zip is then removed.
 */
export async function takeBackZip(zip: File): Promise<File> {
  try {
    const held = newZip(workFolder());
    await zip.move(held);
    return new File(held.uri);
  } catch (error) {
    discardZip(zip);
    throw error;
  }
}

/** The zip can always be made again. */
export function discardZip(zip: File): void {
  try {
    remove(zip);
  } catch {
    // Cleaned up with the shared files, or at the next start.
  }
}

/** Some apps give a code instead of the file name, or put the code of the SD card before it. */
function readableName(file: File): string | null {
  const name = file.name.split(':').at(-1)!;
  return name.endsWith('.zip') ? name : null;
}

/** Android does not tell whether the other app saved the file. */
export async function shareZip(zip: File, dialogTitle: string): Promise<void> {
  await Sharing.shareAsync(zip.uri, { mimeType: ZIP, dialogTitle });
}

function isZip(file: File): boolean {
  const handle = file.open(FileMode.ReadOnly);
  try {
    const [p, k] = handle.readBytesSync(2);
    return p === 0x50 && k === 0x4b;
  } finally {
    handle.close();
  }
}

/** Any file in the zip. It is removed after its use; an error in `use` means that it is damaged. */
export type ZipFiles = { take: <T>(name: string, password: string | null, use: (file: File) => Promise<T>) => Promise<T> };

function reader(zip: File, folder: Directory): ZipReader & ZipImages & ZipFiles {
  const sizes = new Map<string, number>();
  const freeSpace = (): number => Paths.availableDiskSpace;

  /** Unpacks one file, and removes it after its use. */
  async function take<T>(name: string, password: string | null, use: (file: File) => Promise<T>): Promise<T> {
    const file = new File(folder, name);
    try {
      if (password === null) await unzip(zip.uri, folder.uri, { entries: [name] });
      else await unzipWithPassword(zip.uri, folder.uri, password, [name]);
      return await use(file);
    } catch (error) {
      if (error instanceof BackupError) throw error;
      if (errorCode(error) === 'ERR_WRONG_PASSWORD') throw new BackupError('wrongPassword');
      if (!zip.exists) throw new BackupError('unreadable');
      throw new BackupError(freeSpace() < (sizes.get(name) ?? 0) + MARGIN ? 'noSpace' : 'damaged');
    } finally {
      remove(file);
    }
  }

  return {
    freeSpace,
    take,

    async files() {
      try {
        const files = await listContents(zip.uri);
        return files.map(({ path, size, isEncrypted }) => {
          sizes.set(path, size);
          return { name: path, size, isEncrypted };
        });
      } catch {
        throw new BackupError(isZip(zip) ? 'unreadable' : 'notBackup');
      }
    },

    read: (name, password) => take(name, password, (file) => file.text()),

    async readImage(name, password) {
      // Not unpacked at all when Draf cannot have made it.
      if ((sizes.get(name) ?? 0) > MAX_IMAGE_BYTES) throw new BackupError('damaged');
      return take(name, password, storeImage);
    },
  };
}

/** `name` is null when the other app does not give a readable one. */
export type PickedBackup = { zip: ZipReader & ZipImages & ZipFiles; name: string | null };

/** Lets the user choose a file and copies it. `onChosen` tells that the picker closed. Returns null when the user cancels. */
export async function pickBackup(onChosen?: () => void): Promise<PickedBackup | null> {
  // Any type: not every app reports a zip as a zip.
  const picked = await File.pickFileAsync({ mimeTypes: '*/*' });
  if (picked.canceled) return null;
  const { result } = picked;
  onChosen?.();
  return inTurn(async () => {
    const folder = emptyWorkFolder();
    const copy = new File(folder, 'picked.zip');
    try {
      await result.copy(copy);
    } catch {
      cleanUpBackups();
      const isFull = Paths.availableDiskSpace < (result.size ?? 0) + MARGIN;
      throw new BackupError(isFull ? 'noSpace' : 'unreadable');
    }
    return { zip: reader(copy, folder), name: readableName(result) };
  });
}
