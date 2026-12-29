// Checks the badges with the versions in Google Play. Run: node --test scripts/badges.test.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { badge, BADGES, main, newest } from './badges.mjs';

const link = (version) => `https://github.com/o/r/releases/tag/v${version}`;
const sent = (version) => [{ state: 'inactive', environment_url: link(version) }, { state: 'success', environment_url: link(version) }, { state: 'in_progress', environment_url: '' }];
const skipped = [{ state: 'success', environment_url: '' }];
const PLAY = 'Google Play Store';
const failed = [{ state: 'failure', environment_url: link('9.9.9') }];

/** GitHub with these deployments, the newest first. Returns the texts of the badges. */
async function made(t, environments, env = {}, status = 200) {
  const site = mkdtempSync(join(tmpdir(), 'draf-badges-'));
  t.mock.method(console, 'log', () => {});
  const fetch = async (url, { headers }) => {
    assert.equal(headers.authorization, 'Bearer token');
    const { pathname, searchParams } = new URL(url);
    const [, name, index] = /deployments\/(.+)_(\d+)\/statuses$/.exec(decodeURIComponent(pathname)) ?? [];
    if (name) return Response.json(environments[name][index], { status });
    const environment = searchParams.get('environment');
    const from = (searchParams.get('page') - 1) * 100;
    return Response.json((environments[environment] ?? []).map((_, i) => ({ id: `${environment}_${i}` })).slice(from, from + 100), { status });
  };
  try {
    await main([site], { GITHUB_REPOSITORY: 'o/r', GH_TOKEN: 'token', ...env }, fetch);
    assert.deepEqual(readdirSync(join(site, 'badges')).sort(), BADGES.map(({ file }) => file).sort());
    return BADGES.map(({ file }) => /aria-label="Google Play (.+?)"/.exec(readFileSync(join(site, 'badges', file), 'utf8'))[1]);
  } catch (error) {
    assert.ok(!existsSync(join(site, 'badges')), 'nothing is written after an error');
    throw error;
  } finally {
    rmSync(site, { recursive: true, force: true });
  }
}

test('shows the last version that was sent, and not yet without one', async (t) => {
  assert.deepEqual(await made(t, {}), ['closed test: not yet']);
  assert.deepEqual(await made(t, { [PLAY]: [sent('1.4.0'), sent('1.3.9')] }), ['closed test: 1.4.0']);
});

test('a failed or skipped upload, or an update of the store page, keeps the version', async (t) => {
  const environments = { [PLAY]: [failed, [], ...Array(120).fill(skipped), sent('1.3.9')] };
  assert.deepEqual(await made(t, environments), ['closed test: 1.3.9']);
});

test('uses the version that this run just sent, but never goes back', async (t) => {
  const environments = { [PLAY]: [sent('1.3.9')] };
  assert.deepEqual(await made(t, environments, { CLOSED_TEST: '1.3.10' }), ['closed test: 1.3.10']);
  assert.deepEqual(await made(t, environments, { CLOSED_TEST: '1.3.8' }), ['closed test: 1.3.9']);
  assert.throws(() => newest('1.3.8', '"><script>'), /not a version/);
});

test('writes nothing when GitHub gives no answer', async (t) => {
  await assert.rejects(made(t, {}, {}, 503), /does not tell which versions were sent \(503\)/);
});

test('the command fails when it cannot make the badges, so the website is not published without them', () => {
  const script = fileURLToPath(new URL('badges.mjs', import.meta.url));
  const { status, stderr } = spawnSync(process.execPath, [script, 'site'], { encoding: 'utf8', env: { PATH: process.env.PATH } });
  assert.equal(status, 1);
  assert.match(stderr, /^ERROR: Use: /);
});

test('ignores a link to something else than a version of Draf', async (t) => {
  const other = (url) => [{ state: 'success', environment_url: url }];
  const environments = { [PLAY]: [other(link('1.4.0-rc1')), other('https://github.com/a/b/releases/tag/v2.0.0'), sent('1.3.9')] };
  assert.deepEqual(await made(t, environments), ['closed test: 1.3.9']);
});

test('an image has the same text for screen readers, and loads nothing', () => {
  const image = badge('Google Play closed test', '1.3.8');
  assert.match(image, /role="img" aria-label="Google Play closed test: 1\.3\.8">\n<title>Google Play closed test: 1\.3\.8<\/title>/);
  assert.match(image, />1\.3\.8<\/text>/);
  assert.match(image, /#2c974b/);
  assert.match(badge('Google Play closed test'), /#6a737d[^]*>not yet<\/text>/);
  assert.doesNotMatch(image.replace('http://www.w3.org/2000/svg', ''), /https?:|<script|href/);
});
