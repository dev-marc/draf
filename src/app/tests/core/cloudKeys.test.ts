import { expect, it } from 'vitest';
import { cloudErrorOf } from '../../src/core/cloud/errors';
import { deriveKeys, fileNameOf, hmac } from '../../src/core/cloud/keys';
import { nodeCrypto } from '../support/cloud';

const { createHmac } = process.getBuiltinModule('node:crypto');
const { sha256 } = nodeCrypto;
const PASSWORD = 'K7MQP-3XWRA-H9DTE-V4NCB-8GYJU';
const hex = (bytes: Uint8Array) => Buffer.from(bytes).toString('hex');

it('makes the same HMAC as another implementation, for every length of the key', async () => {
  for (const length of [0, 1, 29, 63, 64, 65, 200]) {
    const [key, message] = [Buffer.alloc(length, 7), Buffer.from('message')];
    expect(hex(await hmac(sha256, key, message))).toBe(createHmac('sha256', key).update(message).digest('hex'));
  }
});

it('derives values in the form that the server accepts', async () => {
  const keys = await deriveKeys(sha256, PASSWORD);
  expect(keys.id).toMatch(/^[\w-]{22}$/);
  expect(keys.accessKey).toMatch(/^[\w-]{43}$/);
  expect(keys.encryptionKey).toHaveLength(32);
  expect(await fileNameOf(sha256, keys, 'run-1')).toMatch(/^[\w-]{22}$/);
});

// If this fails, no runner can restore a backup of an earlier version any more.
it('never derives anything else from the same password', async () => {
  const keys = await deriveKeys(sha256, PASSWORD);
  const expected = (label: string) => createHmac('sha256', PASSWORD).update(`draf cloud backup 1: ${label}`).digest();
  expect(keys.id).toBe(expected('id').subarray(0, 16).toString('base64url'));
  expect(keys.accessKey).toBe(expected('access key').toString('base64url'));
  expect(hex(keys.encryptionKey)).toBe(expected('encryption key').toString('hex'));
  expect(await fileNameOf(sha256, keys, 'run-1'))
    .toBe(createHmac('sha256', expected('file names')).update('run-1').digest().subarray(0, 16).toString('base64url'));
});

it('derives something else for every password and purpose', async () => {
  const [a, b] = [await deriveKeys(sha256, PASSWORD), await deriveKeys(sha256, `${PASSWORD.slice(0, -1)}V`)];
  const all = [a, b].flatMap((k) => [k.id, k.accessKey, hex(k.encryptionKey), hex(k.nameKey)]);
  expect(new Set(all).size).toBe(8);
  expect(await fileNameOf(sha256, a, 'run-1')).not.toBe(await fileNameOf(sha256, b, 'run-1'));
  expect(await fileNameOf(sha256, a, 'run-1')).not.toBe(await fileNameOf(sha256, a, 'run-2'));
});

it('only believes the API itself that a backup is gone', () => {
  const code = (status: number, error: unknown) => cloudErrorOf(status, error).code;
  expect(code(404, 'not_found')).toBe('missing');
  expect(code(410, 'closed')).toBe('closed');
  expect([code(413, 'full'), code(413, 'too_large')]).toEqual(['full', 'tooLarge']);
  for (const [status, error] of [[404, null], [404, undefined], [410, null], [413, null], [429, 'too_many'], [500, null], [200, null]] as const) {
    expect(code(status, error)).toBe('refused');
  }
});
