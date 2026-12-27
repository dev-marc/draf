import { AESEncryptionKey, AESSealedData, aesDecryptAsync, aesEncryptAsync, CryptoDigestAlgorithm, digest } from 'expo-crypto';
import { createCloudBackup } from '../core/cloud/cloudBackup';
import { CloudError, cloudErrorOf } from '../core/cloud/errors';
import type { CloudCrypto, CloudServer } from '../core/ports';
import { SHARE_SITE } from '../core/sharing/link';
import { cloudPasswords } from './password';
import { controller, store } from './recorder';

/** Five megabytes over a slow connection. */
const FILE_MS = 60_000;
/** Deleting a large backup takes the server a while. */
const REQUEST_MS = 30_000;

const bytesOf = (text: string): Uint8Array => new TextEncoder().encode(text);

const crypto: CloudCrypto = {
  // A copy, because the type of the package does not accept a view on shared memory.
  sha256: async (bytes) => new Uint8Array(await digest(CryptoDigestAlgorithm.SHA256, new Uint8Array(bytes))),
  async encrypt(text, key, context) {
    // AES-GCM. The result is the nonce of 12 bytes, the encrypted text and the tag of 16 bytes.
    const sealed = await aesEncryptAsync(bytesOf(text), await AESEncryptionKey.import(key), { additionalData: bytesOf(context) });
    return sealed.combined('base64');
  },
  async decrypt(content, key, context) {
    const text = await aesDecryptAsync(AESSealedData.fromCombined(content), await AESEncryptionKey.import(key), {
      output: 'bytes', additionalData: bytesOf(context),
    });
    return new TextDecoder().decode(text);
  },
};

const requests = new Set<AbortController>();

type Access = { id: string; accessKey: string };

/** Reads the answer within the same time limit. Everything without an answer counts as offline. */
async function send<T>(
  method: string, { id, accessKey }: Access, name: string | null, read: (response: Response) => Promise<T>, body?: string,
): Promise<T> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), name === null ? REQUEST_MS : FILE_MS);
  requests.add(abort);
  try {
    const response = await fetch(`${SHARE_SITE}/api/backups/${id}${name === null ? '' : `/files/${name}`}`, {
      method,
      headers: { 'X-Draf-Access-Key': accessKey, ...(body !== undefined && { 'Content-Type': 'text/plain' }) },
      body,
      signal: abort.signal,
    });
    return await read(response);
  } catch (error) {
    throw error instanceof CloudError ? error : new CloudError('offline');
  } finally {
    requests.delete(abort);
    clearTimeout(timer);
  }
}

/** What the API says is wrong; null when the answer does not come from the API. */
async function errorIn(response: Response): Promise<unknown> {
  try {
    return ((await response.json()) as { error?: unknown } | null)?.error;
  } catch {
    return null;
  }
}

async function done(response: Response): Promise<void> {
  if (response.status !== 204) throw cloudErrorOf(response.status, await errorIn(response));
}

const server: CloudServer = {
  create: (backup) => send('PUT', backup, null, done),
  close: (backup) => send('DELETE', backup, null, done),
  remove: (backup, name) => send('DELETE', backup, name, done),
  open: (backup) =>
    send('GET', backup, null, async (response) => {
      if (response.status !== 200) throw cloudErrorOf(response.status, await errorIn(response));
      const { files } = (await response.json()) as { files?: unknown };
      if (!Array.isArray(files)) throw new CloudError('refused');
      return files as string[];
    }),
  add: (backup, name, content) =>
    send('PUT', backup, name, async (response) => {
      if (response.status === 204) return;
      const error = await errorIn(response);
      // The answer to an earlier upload got lost.
      if (response.status !== 409 || error !== 'exists') throw cloudErrorOf(response.status, error);
    }, content),
  read: (backup, name) =>
    send('GET', backup, name, async (response) => {
      if (response.status === 200) return response.text();
      const error = await errorIn(response);
      if (response.status === 404 && error === 'no_file') return null;
      throw cloudErrorOf(response.status, error);
    }),
  cancel: () => requests.forEach((abort) => abort.abort()),
};

const isRecording = (): boolean => controller.view().state.phase !== 'idle';

// Module level, so that uploads go on when Android creates the screen again.
export const cloud = createCloudBackup({ store, server, crypto, passwords: cloudPasswords, now: Date.now, isRecording });

let wasRecording = isRecording();
controller.subscribe(() => {
  const recording = isRecording();
  if (recording === wasRecording) return;
  wasRecording = recording;
  if (recording) cloud.pause();
  // The run was stopped just now.
  else cloud.refresh();
});
