// Checks a running Cloud API.
//   node scripts/check-cloud.mjs <address>              makes, fills, restores and deletes a backup of random data
//   node scripts/check-cloud.mjs <address> reachable    writes nothing: visitors are forwarded, and the API and storage answer
//   node scripts/check-cloud.mjs <address> trial        the same, but the API must not have any storage
// The first one counts as one new backup and two uploads for the limits.
import { randomBytes } from 'node:crypto';

const [address, mode = 'backup'] = process.argv.slice(2);
if (!address || !['backup', 'reachable', 'trial'].includes(mode)) {
  console.error('Use: node scripts/check-cloud.mjs <address> [reachable|trial]');
  process.exit(2);
}
const site = new URL(address).origin;
const text = (bytes) => randomBytes(bytes).toString('base64url');
const get = (path, options = {}) => fetch(`${site}${path}`, { signal: AbortSignal.timeout(60_000), ...options });
const request = (method, path, options = {}) => get(`/api/backups/${path}`, { method, ...options });
const withKey = () => ({ headers: { 'X-Draf-Access-Key': text(32) } });

async function step(name, expected, response) {
  const { status } = response;
  const body = await response.text();
  if (status !== expected) throw new Error(`${name}: expected ${expected}, but got ${status} ${body.slice(0, 200)}`);
  console.log(`OK  ${name}`);
  return body;
}

async function checkReachable() {
  const front = await get('/', { redirect: 'manual' });
  await step('Visitors are forwarded', 302, front);
  const to = front.headers.get('location');
  if (to !== 'https://draf.run' && to !== 'https://draf.run/') throw new Error(`Visitors are forwarded to ${to}.`);
  const isTrial = mode === 'trial';
  const answer = await request('GET', text(16), withKey());
  if (isTrial && answer.status === 404) throw new Error('The trial can reach a storage account.');
  const body = await step(isTrial ? 'The API answers, without storage' : 'The API and the storage answer', isTrial ? 503 : 404, answer);
  if (JSON.parse(body).error !== (isTrial ? 'unavailable' : 'not_found')) throw new Error('This answer does not come from the API of Draf.');
}

async function checkBackup() {
  const [backup, own, other] = [text(16), withKey(), withKey()];
  const files = new Map([[text(16), text(2000)], [text(16), text(2000)]]);
  const open = async () => JSON.parse(await step('Open the backup', 200, await request('GET', backup, own))).files.sort();
  await step('It does not exist yet', 404, await request('GET', backup, own));
  await step('Make a backup', 204, await request('PUT', backup, own));
  for (const [name, content] of files) await step('Add a file to it', 204, await request('PUT', `${backup}/files/${name}`, { ...own, body: content }));
  if (String(await open()) !== String([...files.keys()].sort())) throw new Error('The backup has other files.');
  for (const [name, content] of files) {
    if (await step('Restore a file', 200, await request('GET', `${backup}/files/${name}`, own)) !== content) throw new Error('The server gave back something else.');
  }
  const [first, second] = files.keys();
  await step('Refuse a wrong key', 403, await request('GET', backup, other));
  await step('Refuse to delete it with a wrong key', 403, await request('DELETE', backup, other));
  await step('Delete one file', 204, await request('DELETE', `${backup}/files/${first}`, own));
  if (String(await open()) !== second) throw new Error('The file is still there, or the other one is gone.');
  await step('Delete the backup', 204, await request('DELETE', backup, own));
  await step('It stays deleted', 410, await request('GET', `${backup}/files/${second}`, own));
}

try {
  await (mode === 'backup' ? checkBackup() : checkReachable());
  console.log(mode === 'backup' ? 'The cloud backup works.' : 'The Cloud API answers.');
} catch (error) {
  console.error(`FAILED  ${error.message}`);
  process.exitCode = 1;
}
