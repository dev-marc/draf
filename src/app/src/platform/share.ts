import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

const MAX_AGE_MS = 60 * 60 * 1000;

export const shareFolder = (): Directory => new Directory(Paths.cache, 'share');

/** Until when a file is still used, for files that can be older than their use. */
const usedUntil = new Map<string, number>();
/** Keeps a file for an hour from now, or for as long as Draf itself needs it. */
export const keepFile = (uri: string, needed = false): void => void usedUntil.set(uri, needed ? Infinity : Date.now() + MAX_AGE_MS);
export const releaseFile = (uri: string): void => void usedUntil.delete(uri);

/** Deletes files older than an hour. A receiving app may still be reading a newer one. */
export function cleanUpShares(now = Date.now()): void {
  try {
    const folder = shareFolder();
    if (!folder.exists) return;
    for (const entry of folder.list()) {
      if (entry instanceof File && now - (entry.lastModified ?? 0) > MAX_AGE_MS && now > (usedUntil.get(entry.uri) ?? 0)) entry.delete();
    }
  } catch {
    // Only leftovers in the cache: the next share tries again.
  }
}

export async function shareGpx(name: string, content: string, dialogTitle: string): Promise<void> {
  cleanUpShares();
  const folder = shareFolder();
  folder.create({ intermediates: true, idempotent: true });
  const file = new File(folder, name);
  file.writeSync(content);
  await Sharing.shareAsync(file.uri, { mimeType: 'application/gpx+xml', dialogTitle });
}
