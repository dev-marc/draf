// Run: node --test scripts/cloud-sbom.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { cloudSbom } from './cloud-sbom.mjs';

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
