import { parseShareHash } from '../../../app/src/core/sharing/link';
import { parseSharedRun, type SharedRun } from '../../../app/src/core/sharing/payload';

const TIMEOUT_MS = 30_000;
const NONCE_BYTES = 12;

/** Null when the text was changed, or belongs to another key. */
async function decrypt(content: string, key: string): Promise<string | null> {
  try {
    const bytes = (base64: string) => Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    const sealed = bytes(content);
    const secret = await crypto.subtle.importKey(
      'raw', bytes(key.replace(/-/g, '+').replace(/_/g, '/')), 'AES-GCM', false, ['decrypt'],
    );
    const opened = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: sealed.subarray(0, NONCE_BYTES) }, secret, sealed.subarray(NONCE_BYTES),
    );
    return new TextDecoder().decode(opened);
  } catch {
    return null;
  }
}

/** Null when the link is incomplete, expired or removed. Rejects when the server cannot be reached. */
export async function openRun(hash: string): Promise<SharedRun | null> {
  const link = parseShareHash(hash);
  if (!link) return null;
  // Only the id: the key stays in the browser.
  const response = await fetch(`/api/runs/${link.id}`, { cache: 'no-store', signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`status ${response.status}`);
  const text = await decrypt(await response.text(), link.key);
  return text === null ? null : parseSharedRun(text);
}
