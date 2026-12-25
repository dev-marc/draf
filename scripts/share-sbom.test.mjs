// Run: node --test scripts/share-sbom.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { shareSbom } from './share-sbom.mjs';

const read = (path) => JSON.parse(readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8'));
const npm = read('web/package-lock.json');
const nuget = read('functions/Draf.Api/packages.lock.json');

test('lists every package of the page and the API, but no development packages', () => {
  const purls = shareSbom(npm, nuget).components.map(({ purl }) => purl);
  assert.ok(purls.some((purl) => purl.startsWith('pkg:npm/%40fontsource/anton@')));
  assert.ok(purls.some((purl) => /^pkg:nuget\/Azure\.Core@\d/.test(purl)), 'packages of packages too');
  assert.ok(!purls.some((purl) => purl.startsWith('pkg:npm/vite@')));
  assert.ok(purls.every((purl) => !purl.endsWith('undefined')));
});

test('refuses a list that is not complete', () => {
  assert.throws(() => shareSbom(npm, { dependencies: {} }), /Azure\.Storage\.Blobs/);
});
