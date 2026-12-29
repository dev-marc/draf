// Run: node --test scripts/cloud-sbom.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { cloudSbom } from './cloud-sbom.mjs';
import { lockSbom } from './lock-sbom.mjs';

const lock = JSON.parse(readFileSync(new URL('../src/functions/Draf.Api/packages.lock.json', import.meta.url), 'utf8'));

test('lists every package of the API, also packages of packages', () => {
  const purls = cloudSbom(lock).components.map(({ purl }) => purl);
  assert.ok(purls.some((purl) => /^pkg:nuget\/Azure\.Core@\d/.test(purl)));
  assert.equal(new Set(purls).size, purls.length);
  assert.ok(purls.every((purl) => !purl.endsWith('undefined')));
});

test('refuses a list that is not complete', () => {
  assert.throws(() => cloudSbom({ dependencies: {} }), /Azure\.Storage\.Blobs/);
});

test('a pull request checks the packages of the app and of the API', () => {
  const names = lockSbom().components.map(({ purl }) => purl);
  assert.equal(new Set(names).size, names.length);
  for (const start of ['pkg:npm/expo@', 'pkg:npm/react-native@', 'pkg:nuget/Azure.Storage.Blobs@']) assert.ok(names.some((name) => name.startsWith(start)), start);
});
