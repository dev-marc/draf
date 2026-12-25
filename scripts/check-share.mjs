// Checks that sharing works on a real server: uploads a random test file, reads it and removes it again.
//   node scripts/check-share.mjs https://share.draf.run
//   node scripts/check-share.mjs https://share.draf.run reachable   only checks that the page, its preview image and the API answer
// The test file is not a run. Each full check counts as two uploads for the limits.
import { randomBytes } from 'node:crypto';

const [address, mode] = process.argv.slice(2);
if (!address || (mode && mode !== 'reachable')) {
  console.error('Use: node scripts/check-share.mjs <address> [reachable]');
  process.exit(2);
}
const site = new URL(address).origin;
const text = (bytes) => randomBytes(bytes).toString('base64url');
const call = (method, id, options = {}) =>
  fetch(`${site}/api/runs/${id}`, { method, signal: AbortSignal.timeout(60_000), ...options });

async function step(name, expected, response) {
  const { status } = response;
  const body = await response.text();
  if (status !== expected) throw new Error(`${name}: expected ${expected}, but got ${status} ${body.slice(0, 200)}`);
  console.log(`OK  ${name}`);
  return body;
}

try {
  const page = await fetch(site, { signal: AbortSignal.timeout(60_000) });
  const html = await step('The page opens', 200, page);
  if (!page.headers.get('content-security-policy')) throw new Error('The page has no security headers: staticwebapp.config.json is missing.');
  // The address in the page is always that of the real site. This checks the same file on this server.
  const image = /<meta property="og:image" content="([^"]+)"/.exec(html)?.[1];
  if (!image) throw new Error('The page has no preview image.');
  const preview = await fetch(new URL(new URL(image).pathname, site), { signal: AbortSignal.timeout(60_000) });
  await step('The preview image opens', 200, preview);
  if (preview.headers.get('content-type') !== 'image/png') throw new Error('The preview image is not a PNG.');
  const missing = await step('The API and the storage answer', 404, await call('GET', text(16)));
  if (JSON.parse(missing).error !== 'not_found') throw new Error('This answer does not come from the API of Draf.');

  if (!mode) {
    // The second upload has a made-up sender. If the server believes it, it counts as another address.
    for (const headers of [{}, { 'X-Forwarded-For': '198.51.100.7' }]) {
      const [id, code, content] = [text(16), text(32), text(2000)];
      const own = { 'X-Draf-Delete-Code': code };
      const { expiresAt } = JSON.parse(await step('Upload', 201, await call('PUT', id, { headers: { ...own, ...headers }, body: content })));
      const days = (expiresAt - Date.now()) / 86_400_000;
      if (Math.abs(days - 7) > 0.01) throw new Error(`The file expires in ${days} days instead of 7.`);
      if (await step('Read', 200, await call('GET', id)) !== content) throw new Error('The server gave back something else.');
      await step('Refuse to remove it with a wrong code', 403, await call('DELETE', id, { headers: { 'X-Draf-Delete-Code': text(32) } }));
      await step('Remove', 204, await call('DELETE', id, { headers: own }));
      await step('It is gone', 404, await call('GET', id));
    }
    console.log('Sharing works.');
  }
} catch (error) {
  console.error(`FAILED  ${error.message}`);
  process.exitCode = 1;
}
