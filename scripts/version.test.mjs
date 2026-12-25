// Checks the version numbers of releases. Run: node --test scripts/version.test.mjs
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { expired, nextRelease, nextVersion } from './version.mjs';

test('starts at 0.1 and counts on, also past 0.9', () => {
  assert.equal(nextVersion([], 0), '0.1');
  assert.equal(nextVersion(['v0.1'], 0), '0.2');
  assert.equal(nextVersion(['v0.10', 'v0.9', 'v0.2'], 0), '0.11');
  assert.equal(nextVersion(['v0.9', 'v0.8'], 0), '0.10');
});

test('a new main number starts at .0 and cannot go back', () => {
  assert.equal(nextVersion(['v0.12'], 1), '1.0');
  assert.equal(nextVersion(['v0.12', 'v1.0'], 1), '1.1');
  assert.throws(() => nextVersion(['v1.0'], 0), /cannot go back/);
});

test('ignores tags that are not a version', () => {
  assert.equal(nextVersion(['v1.2.0', 'v0.3-test', 'version', 'v0.07', 'v0.2'], 0), '0.3');
});

test('keeps the 5 newest releases, by number and not by text', () => {
  const tags = ['v0.8', 'v0.11', 'v0.9', 'v0.12', 'v0.10', 'v0.7', 'other'];
  assert.deepEqual(expired(tags), ['v0.7']);
  assert.deepEqual(expired(['v1.0', ...tags]), ['v0.8', 'v0.7']);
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
    assert.equal(nextRelease(repo, 0), '0.1');
    git('tag', 'v0.1');
    assert.throws(() => nextRelease(repo, 0), /already released as v0\.1/);
    commit('two');
    assert.equal(nextRelease(repo, 0), '0.2');
    commit('three');
    git('tag', 'v0.2');
    git('checkout', '--detach', 'HEAD~1');
    assert.throws(() => nextRelease(repo, 0), /does not contain release v0\.2/);
  } finally {
    rmSync(repo, { recursive: true, force: true });
  }
});
