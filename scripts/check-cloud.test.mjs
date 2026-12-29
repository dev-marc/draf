// Run: node --test scripts/check-cloud.test.mjs
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const config = JSON.parse(readFileSync(new URL('../src/cloud/staticwebapp.config.json', import.meta.url), 'utf8'));

/** A server that follows the configuration for Azure, with this answer from the API. */
async function check(mode, { status, error, routes = config.routes }) {
  const server = createServer((request, response) => {
    const route = routes.find((item) => item.route === request.url);
    if (route) response.writeHead(route.statusCode, { Location: route.redirect }).end();
    else response.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify({ error }));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const script = fileURLToPath(new URL('check-cloud.mjs', import.meta.url));
  const result = await new Promise((resolve) => {
    execFile(process.execPath, [script, `http://127.0.0.1:${server.address().port}`, mode], (failure, stdout, stderr) =>
      resolve({ code: failure?.code ?? 0, output: stdout + stderr }));
  });
  server.close();
  return result;
}

test('accepts a Cloud API that forwards visitors and reaches its storage', async () => {
  assert.equal((await check('reachable', { status: 404, error: 'not_found' })).code, 0);
});

test('refuses a Cloud API without storage, or one that does not forward visitors', async () => {
  assert.equal((await check('reachable', { status: 503, error: 'unavailable' })).code, 1);
  assert.equal((await check('reachable', { status: 404, error: 'not_found', routes: [] })).code, 1);
});

test('refuses a trial that can reach a storage account', async () => {
  assert.equal((await check('trial', { status: 503, error: 'unavailable' })).code, 0);
  const { code, output } = await check('trial', { status: 404, error: 'not_found' });
  assert.deepEqual([code, /can reach a storage account/.test(output)], [1, true]);
});
