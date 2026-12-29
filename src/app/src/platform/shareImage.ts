import { uuid } from 'expo';
import { File } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import type { Box, MapView } from '../core/shareImage';
import { cleanUpShares, keepFile, releaseFile, shareFolder } from './share';

/** Without a connection the map may never answer. */
const MAP_TIMEOUT_MS = 30_000;

export function deleteFile(uri: string): void {
  releaseFile(uri);
  try {
    new File(uri).delete();
  } catch {
    // Only a leftover in the cache, which Android clears.
  }
}

/** Between the shared files, which are cleaned up later if Android closes the app before the runner leaves the page. */
async function keepMap(uri: string): Promise<string> {
  try {
    const folder = shareFolder();
    folder.create({ intermediates: true, idempotent: true });
    const file = new File(folder, `map-${uuid.v4().slice(0, 8)}.png`);
    await new File(uri).move(file);
    keepFile(file.uri, true);
    return file.uri;
  } catch {
    return uri;
  }
}

/** The map behind the route, as a temporary file. */
export async function loadBackground(view: MapView, units: Box): Promise<string> {
  // Loaded here, because the package may only be loaded after the runner agreed to the map.
  const { mapPicture } = require('./mapTiles') as typeof import('./mapTiles');
  let isLate = false;
  const picture = mapPicture(view, units).then((uri) => {
    if (isLate) deleteFile(uri);
    return uri;
  });
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await keepMap(await Promise.race([
      picture,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          isLate = true;
          reject(new Error('timeout'));
        }, MAP_TIMEOUT_MS);
      }),
    ]));
  } finally {
    clearTimeout(timer);
  }
}

/** Keeps the image for other apps, like an exported file. The name says nothing, and is new because the app shows files by name. */
export async function saveImage(base64: string): Promise<string> {
  cleanUpShares();
  const folder = shareFolder();
  folder.create({ intermediates: true, idempotent: true });
  const file = new File(folder, `draf-${uuid.v4().slice(0, 8)}.png`);
  await file.write(base64, { encoding: 'base64' });
  return file.uri;
}

export function shareImage(uri: string, dialogTitle: string): Promise<void> {
  // The image can have been on the screen for a long time.
  keepFile(uri);
  return Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle });
}
