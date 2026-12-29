// Checks the version numbers of releases. Run: node --test scripts/version.test.mjs
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { expired, mergedVersion, mustBeNew, mustBeReleasable, pullRequestVersion, versionOf } from './version.mjs';

test('only the main branch of a version has a version', () => {
  assert.equal(versionOf('v1.4.0/main'), '1.4.0');
  assert.equal(versionOf('v1.10.12/main'), '1.10.12');
  for (const branch of ['v1.4.0/feature-x', 'v1.4.0', 'v1.4/main', 'v1.04.0/main', 'xv1.4.0/main', 'v1.4.0/main/x', 'main', '', undefined]) assert.equal(versionOf(branch), null);
});

test('a version must be newer than every release, by number and not by text', () => {
  assert.equal(mustBeNew('1.4.0', ['v1.3.8', 'v0.7', 'other']), '1.4.0');
  assert.equal(mustBeNew('1.3.10', ['v1.3.9']), '1.3.10');
  assert.equal(mustBeNew('1.0.0', []), '1.0.0');
  assert.throws(() => mustBeNew('1.4.0', ['v1.4.0', 'v1.3.8']), /1\.4\.0 is already released/);
  assert.throws(() => mustBeNew('1.3.9', ['v1.3.10']), /v1\.3\.10 is already released, which is newer/);
});

test('a pull request gets the version of its branches', () => {
  assert.equal(pullRequestVersion('v1.4.0/main', 'v1.4.0/feature-x', ['v1.3.8']), '1.4.0');
  assert.equal(pullRequestVersion('main', 'v1.4.0/main', ['v1.3.8']), '1.4.0');
  assert.throws(() => pullRequestVersion('main', 'v1.4.0/main', ['v1.4.0']), /already released/);
  assert.throws(() => pullRequestVersion('main', 'v1.4.0/feature-x', []), /Only a version branch/);
  assert.throws(() => pullRequestVersion('main', 'fix', []), /Only a version branch/);
  assert.throws(() => pullRequestVersion('other', 'v1.4.0/main', []), /other is not a version branch/);
});

const pull = (ref, sha, more) => ({ merged_at: '2026-12-29T10:00:00Z', merge_commit_sha: sha, base: { ref: 'main' },
  head: { ref, sha: `head-${sha}`, repo: { full_name: 'o/r' } }, ...more });

test('a merge releases the version of its own pull request only', () => {
  const pulls = [pull('v1.4.0/main', 'a'), pull('docs', 'b'), pull('v1.3.9/main', 'c', { merged_at: '2026-12-28T10:00:00Z' })];
  assert.deepEqual(mergedVersion(pulls, 'o/r', 'a'), { version: '1.4.0', head: 'head-a' });
  assert.equal(mergedVersion(pulls, 'o/r', 'b'), null, 'documentation or the website');
  assert.equal(mergedVersion(pulls, 'o/r', 'd'), null);
  assert.equal(mergedVersion(pulls.reverse(), 'o/r').version, '1.4.0', 'by hand: the last one');
});

test('a branch of a fork, another base or a closed pull request releases nothing', () => {
  const head = (full_name) => ({ head: { ref: 'v1.4.0/main', sha: 'x', repo: full_name && { full_name } } });
  for (const more of [head('x/r'), head(null), { base: { ref: 'v1.5.0/main' } }, { merged_at: null }]) {
    assert.equal(mergedVersion([pull('v1.4.0/main', 'a', more)], 'o/r', 'a'), null);
  }
});

const script = fileURLToPath(new URL('version.mjs', import.meta.url));

test('the command writes the merged version for GitHub, and fails when GitHub does not know the merge yet', () => {
  const run = (pulls, ...args) => spawnSync(process.execPath, [script, 'merged', ...args], { input: JSON.stringify(pulls), encoding: 'utf8', env: { ...process.env, GITHUB_REPOSITORY: 'o/r' } });
  assert.equal(run([pull('v1.4.0/main', 'a')], 'a').stdout, 'version=1.4.0\nhead=head-a\n');
  assert.equal(run([pull('docs', 'a')], 'a').stdout, 'version=\nhead=\n');
  assert.equal(run([], 'a').status, 1);
  // GitHub can already list the pull request, but not yet as merged by this commit. That is not a merge of only documentation.
  for (const more of [{ merged_at: null }, { merge_commit_sha: 'b' }]) assert.equal(run([{ ...pull('v1.4.0/main', 'a'), ...more }], 'a').status, 1);
});

test('keeps the 5 newest releases, by number and not by text', () => {
  const tags = ['v0.8', 'v0.11', 'v0.9', 'v0.12', 'v0.10', 'v0.7', 'other'];
  assert.deepEqual(expired(tags), ['v0.7']);
  assert.deepEqual(expired(['v1.0.0', ...tags]), ['v0.8', 'v0.7']);
  assert.deepEqual(expired(['v1.0.10', 'v0.7', 'v1.0.9', 'v1.1.0', 'v1.0.0', 'v0.10']), ['v0.7']);
  assert.deepEqual(expired(['v0.1', 'v0.2', 'v0.3', 'v0.4', 'v0.5']), []);
});

test('the command reads release tags line by line', () => {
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
    assert.throws(() => mustBeReleasable('0.7.0', repo), /v0\.7 is already released/);
    commit('two');
    assert.equal(mustBeReleasable('1.0.0', repo), '1.0.0');
    assert.throws(() => mustBeReleasable('1.0', repo), /not a version/);
    commit('three');
    git('tag', 'v1.0.0');
    assert.throws(() => mustBeReleasable('1.0.0', repo), /1\.0\.0 is already released/);
    git('checkout', '--detach', 'HEAD~1');
    assert.throws(() => mustBeReleasable('1.0.1', repo), /does not contain release v1\.0\.0/);
  } finally {
    rmSync(repo, { recursive: true, force: true });
  }
});
