// Checks the version numbers of releases. Run: node --test scripts/version.test.mjs
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { expired, nextRelease, nextVersion } from './version.mjs';

test('goes from 0.7 to 1.0.0 and counts on, also past 1.0.9', () => {
  assert.equal(nextVersion(['v0.7', 'v0.6'], '1.0'), '1.0.0');
  assert.equal(nextVersion(['v0.7', 'v1.0.0'], '1.0'), '1.0.1');
  assert.equal(nextVersion(['v1.0.10', 'v1.0.9', 'v1.0.2', 'v0.7'], '1.0'), '1.0.11');
  assert.equal(nextVersion([], '1.0'), '1.0.0');
});

test('a new series starts at .0 and cannot go back', () => {
  assert.equal(nextVersion(['v1.0.12'], '1.1'), '1.1.0');
  assert.equal(nextVersion(['v1.0.12', 'v1.1.0'], '1.1'), '1.1.1');
  assert.equal(nextVersion(['v1.10.3'], '2.0'), '2.0.0');
  assert.throws(() => nextVersion(['v1.1.0'], '1.0'), /cannot go back/);
  assert.throws(() => nextVersion(['v2.0.0'], '1.9'), /cannot go back/);
});

test('skips to the lowest number of a series, and then counts on', () => {
  assert.equal(nextVersion(['v1.3.0', 'v1.2.1']), '1.3.5');
  assert.equal(nextVersion(['v1.3.5', 'v1.3.0']), '1.3.6');
  assert.equal(nextVersion(['v1.3.10', 'v1.3.5']), '1.3.11');
  assert.equal(nextVersion(['v1.3.5'], '1.4'), '1.4.0');
  assert.equal(nextVersion(['v1.3.5'], '1.30'), '1.30.0');
});

test('ignores tags that are not a version', () => {
  assert.equal(nextVersion(['v1.0.3-test', 'version', 'v1.0.07', 'v1.0.0.9', 'v1.0.2'], '1.0'), '1.0.3');
});

test('keeps the 5 newest releases, by number and not by text', () => {
  const tags = ['v0.8', 'v0.11', 'v0.9', 'v0.12', 'v0.10', 'v0.7', 'other'];
  assert.deepEqual(expired(tags), ['v0.7']);
  assert.deepEqual(expired(['v1.0.0', ...tags]), ['v0.8', 'v0.7']);
  assert.deepEqual(expired(['v1.0.10', 'v0.7', 'v1.0.9', 'v1.1.0', 'v1.0.0', 'v0.10']), ['v0.7']);
  assert.deepEqual(expired(['v0.1', 'v0.2', 'v0.3', 'v0.4', 'v0.5']), []);
});

test('the command reads release tags line by line', () => {
  const script = fileURLToPath(new URL('version.mjs', import.meta.url));
  const input = 'v0.1\nv0.2\nv0.3\nv0.4\nv0.5\nv0.6\nv0.7\n';
  assert.equal(execFileSync(process.execPath, [script, 'expired'], { input, encoding: 'utf8' }), 'v0.2\nv0.1\n');
});

test('releases only a commit that is newer than every release', () => {
  const repo = mkdtempSync(join(tmpdir(), 'draf-version-'));
  try {
    const git = (...args) => execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid',
      '-c', 'commit.gpgsign=false', '-c', 'tag.gpgsign=false', ...args], { cwd: repo, stdio: 'pipe' });
    const commit = (name) => git('commit', '--allow-empty', '--no-verify', '-m', name);
    git('init', '-b', 'main');
    commit('one');
    git('tag', 'v0.7');
    assert.throws(() => nextRelease(repo, '1.0'), /already released as v0\.7/);
    commit('two');
    assert.equal(nextRelease(repo, '1.0'), '1.0.0');
    commit('three');
    git('tag', 'v1.0.0');
    git('checkout', '--detach', 'HEAD~1');
    assert.throws(() => nextRelease(repo, '1.0'), /does not contain release v1\.0\.0/);
  } finally {
    rmSync(repo, { recursive: true, force: true });
  }
});
