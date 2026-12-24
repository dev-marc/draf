import { Directory, File, FileMode, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { listContents, unzipWithPassword, zipWithPassword } from 'react-native-zip-archive';
import { BackupError, freeFileName } from '../core/backup';
import type { ZipReader, ZipWriter } from '../core/ports';
import { shareFolder } from './share';

const ZIP = 'application/zip';
const MB = 1024 * 1024;
/** Less than this left after a failure means that the storage is full. */
const MARGIN = 5 * MB;

/** Holds readable run data for a short time. Private to the app. */
const workFolder = (): Directory => new Directory(Paths.cache, 'backup');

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

/** Lets `write` fill a zip and puts the finished zip in the share folder. Leaves nothing readable behind. */
export async function createZip<T>(
  name: string,
  password: string,
  write: (zip: ZipWriter) => Promise<T>,
): Promise<{ zip: File; result: T }> {
  const folder = emptyWorkFolder();
  try {
    const target = new File(folder, 'new.zip');
    const result = await write({
      async add(contents) {
        const files = contents.map((content) => new File(folder, content.name));
        try {
          for (const [i, file] of files.entries()) await file.write(contents[i]!.content);
          await zipWithPassword(files.map((file) => file.uri), target.uri, password, 'AES-256');
        } finally {
          files.forEach(remove);
        }
      },
    });
    const share = shareFolder();
    share.create({ intermediates: true, idempotent: true });
    // An app may still be reading a zip that was shared just now.
    const zip = new File(share, freeFileName(name, share.list().map((entry) => entry.name)));
    await target.move(zip);
    return { zip: new File(zip.uri), result };
  } finally {
    cleanUpBackups();
  }
}

/** The zip can always be made again. */
export function discardZip(zip: File): void {
  try {
    remove(zip);
  } catch {
    // Cleaned up with the shared files.
  }
}

/** Some apps give a code instead of the file name, or put the code of the SD card before it. */
function readableName(file: File): string | null {
  const name = file.name.split(':').at(-1)!;
  return name.endsWith('.zip') ? name : null;
}

async function copyContent(from: File, to: File): Promise<void> {
  const source = from.open(FileMode.ReadOnly);
  try {
    const target = to.open(FileMode.WriteOnly);
    try {
      for (let left = from.size ?? 0; left > 0; ) {
        const bytes = await source.readBytes(Math.min(left, MB));
        if (bytes.length === 0) throw new Error('file_ended_early');
        await target.writeBytes(bytes);
        left -= bytes.length;
      }
    } finally {
      target.close();
    }
  } finally {
    source.close();
  }
}

/**
 * Returns the name of the saved file, or null when the user cancels. Throws unless the whole file is in
 * the chosen folder.
 */
export async function saveToFolder(zip: File): Promise<string | null> {
  let folder: Directory;
  try {
    folder = await Directory.pickDirectoryAsync();
  } catch (error) {
    if (errorCode(error) === 'ERR_PICKER_CANCELLED') return null;
    throw error;
  }
  // Android adds a number to the name when the file is already there.
  const saved = folder.createFile(zip.name, ZIP);
  try {
    await copyContent(zip, saved);
    const [expected, actual] = [await zip.digest('SHA-256'), await saved.digest('SHA-256')];
    if (expected !== actual) throw new Error('file_differs');
  } catch (error) {
    discardZip(saved);
    throw error;
  }
  return readableName(saved) ?? zip.name;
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

function reader(zip: File, folder: Directory): ZipReader {
  const sizes = new Map<string, number>();
  const freeSpace = (): number => Paths.availableDiskSpace;
  return {
    freeSpace,

    async files() {
      try {
        const files = await listContents(zip.uri);
        return files.map(({ path, size }) => {
          sizes.set(path, size);
          return { name: path, size };
        });
      } catch {
        throw new BackupError(isZip(zip) ? 'unreadable' : 'notBackup');
      }
    },

    async read(name, password) {
      const file = new File(folder, name);
      try {
        await unzipWithPassword(zip.uri, folder.uri, password, [name]);
        return await file.text();
      } catch (error) {
        const code = errorCode(error);
        if (code === 'ERR_WRONG_PASSWORD') throw new BackupError('wrongPassword');
        if (code === 'ERR_NOT_PASSWORD_PROTECTED') throw new BackupError('notBackup');
        if (!zip.exists) throw new BackupError('unreadable');
        throw new BackupError(freeSpace() < (sizes.get(name) ?? 0) + MARGIN ? 'noSpace' : 'damaged');
      } finally {
        remove(file);
      }
    },
  };
}

/** `name` is null when the other app does not give a readable one. */
export type PickedBackup = { zip: ZipReader; name: string | null };

/** Lets the user choose a file and copies it. Returns null when the user cancels. */
export async function pickBackup(): Promise<PickedBackup | null> {
  // Any type: not every app reports a zip as a zip.
  const picked = await File.pickFileAsync({ mimeTypes: '*/*' });
  if (picked.canceled) return null;
  const { result } = picked;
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
