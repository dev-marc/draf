import * as Clipboard from 'expo-clipboard';
import { AESEncryptionKey, aesEncryptAsync, getRandomBytes, getRandomValues } from 'expo-crypto';
import { Platform, Share } from 'react-native';
import { SHARE_SITE, toBase64Url } from '../core/sharing/link';
import type { ShareCrypto, ShareServer } from '../core/ports';
import { createSharer } from '../core/sharing/sharer';
import { store } from './recorder';

/** Five megabytes over a slow connection. */
const UPLOAD_MS = 60_000;
const REMOVE_MS = 15_000;
/** From this version, Android itself shows that something was copied. */
const ANDROID_13 = 33;

const randomText = (bytes: number): string => toBase64Url(btoa(String.fromCharCode(...getRandomBytes(bytes))));

const crypto: ShareCrypto = {
  id: () => randomText(16),
  deleteCode: () => randomText(32),
  random: () => getRandomValues(new Uint32Array(1))[0]! / 2 ** 32,
  async encrypt(text) {
    const key = await AESEncryptionKey.generate(256);
    // AES-GCM. The result is the nonce of 12 bytes, the encrypted text and the tag of 16 bytes.
    const sealed = await aesEncryptAsync(new TextEncoder().encode(text), key);
    return { key: toBase64Url(await key.encoded('base64')), content: await sealed.combined('base64') };
  },
};

async function send<T>(method: string, id: string, deleteCode: string, ms: number, read: (response: Response) => Promise<T>, body?: string): Promise<T> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), ms);
  try {
    const response = await fetch(`${SHARE_SITE}/api/runs/${id}`, {
      method,
      headers: { 'X-Draf-Delete-Code': deleteCode, ...(body !== undefined && { 'Content-Type': 'text/plain' }) },
      body,
      signal: abort.signal,
    });
    return await read(response);
  } finally {
    clearTimeout(timer);
  }
}

const server: ShareServer = {
  upload: (id, deleteCode, content) =>
    send('PUT', id, deleteCode, UPLOAD_MS, async (response) => {
      if (response.status !== 201) throw new Error(`upload_${response.status}`);
      const { expiresAt } = (await response.json()) as { expiresAt: unknown };
      if (typeof expiresAt !== 'number') throw new Error('upload_answer');
      return { expiresAt };
    }, content),
  remove: (id, deleteCode) =>
    send('DELETE', id, deleteCode, REMOVE_MS, async (response) => {
      if (response.status === 204) return 'removed';
      // Only the API itself says this. Any other 404 can come from a server that is not set up.
      if (response.status === 404 && ((await response.json()) as { error?: unknown }).error === 'not_found') return 'missing';
      throw new Error(`remove_${response.status}`);
    }),
};

// Module level, so that an upload goes on when Android creates the screen again.
export const sharer = createSharer({ store, server, crypto, now: Date.now });
sharer.start();

/** Opens Android's share menu. */
export const shareText = async (text: string): Promise<void> => {
  await Share.share({ message: text });
};

/** Resolves to whether the app itself must say that it was copied. */
export async function copyText(text: string): Promise<boolean> {
  await Clipboard.setStringAsync(text);
  return Number(Platform.Version) < ANDROID_13;
}
