import { uuid } from 'expo';
import { File } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import type { Box, MapView } from '../core/shareImage';
import { cleanUpShares, shareFolder } from './share';

/** Without a connection the map may never answer. */
const MAP_TIMEOUT_MS = 30_000;

export function deleteFile(uri: string): void {
  try {
    new File(uri).delete();
  } catch {
    // Only a leftover in the cache, which Android clears.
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
    return await Promise.race([
      picture,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          isLate = true;
          reject(new Error('timeout'));
        }, MAP_TIMEOUT_MS);
      }),
    ]);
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

export const shareImage = (uri: string, dialogTitle: string): Promise<void> =>
  Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle });
