export type Sha256 = (bytes: Uint8Array) => Promise<Uint8Array>;

/** What the phone derives from the backup password. Only `id`, `accessKey` and the names of files reach the server. */
export type CloudKeys = {
  id: string;
  accessKey: string;
  encryptionKey: Uint8Array;
  nameKey: Uint8Array;
};

const BLOCK = 64;
const bytesOf = (text: string): Uint8Array => new TextEncoder().encode(text);
const base64Url = (bytes: Uint8Array): string =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

function join(a: Uint8Array, b: Uint8Array): Uint8Array {
  const joined = new Uint8Array(a.length + b.length);
  joined.set(a);
  joined.set(b, a.length);
  return joined;
}

/** HMAC-SHA256, as in RFC 2104. */
export async function hmac(sha256: Sha256, key: Uint8Array, message: Uint8Array): Promise<Uint8Array> {
  const block = new Uint8Array(BLOCK);
  block.set(key.length > BLOCK ? await sha256(key) : key);
  const inner = await sha256(join(block.map((byte) => byte ^ 0x36), message));
  return sha256(join(block.map((byte) => byte ^ 0x5c), inner));
}

/** The password has 125 random bits, so it does not need a slow derivation. Never change a label: it would lose every backup. */
export async function deriveKeys(sha256: Sha256, password: string): Promise<CloudKeys> {
  const derive = (label: string) => hmac(sha256, bytesOf(password), bytesOf(`draf cloud backup 1: ${label}`));
  return {
    id: base64Url((await derive('id')).slice(0, 16)),
    accessKey: base64Url(await derive('access key')),
    encryptionKey: await derive('encryption key'),
    nameKey: await derive('file names'),
  };
}

/** Always the same for a run, so that it is never uploaded twice. Says nothing about the run. */
export const fileNameOf = async (sha256: Sha256, { nameKey }: CloudKeys, runId: string): Promise<string> =>
  base64Url((await hmac(sha256, nameKey, bytesOf(runId))).slice(0, 16));
