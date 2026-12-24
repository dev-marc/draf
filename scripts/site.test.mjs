// Checks the promises of the project website. Run: node --test scripts/site.test.mjs
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const site = new URL('src/site/', root);
const read = (path, base = site) => readFileSync(new URL(path, base), 'utf8');
const html = read('index.html');
const css = read('site.css');
const urls = (text, pattern) => [...text.matchAll(pattern)].map((match) => match[1]);

test('contains no scripts, forms, embeds or inline handlers', () => {
  assert.doesNotMatch(html, /<(script|iframe|object|embed|form|base)\b|\son\w+\s*=|javascript:|http-equiv/i);
  assert.deepEqual(readdirSync(site, { recursive: true }).filter((name) => /\.(m?js|html?)$/i.test(name)), ['index.html']);
});

test('loads only its own files, and they exist', () => {
  const loaded = [
    ...[...html.matchAll(/<link\b[^>]*>/g)].flatMap(([tag]) => urls(tag, /\shref="([^"]*)"/g)),
    ...urls(html, /\s(?:src|srcset|poster|data)="([^"]*)"/g),
    ...urls(css, /url\(\s*["']?([^"')]+)/g),
  ];
  assert.ok(loaded.length >= 5);
  assert.doesNotMatch(css, /@import/i);
  assert.doesNotMatch(html, /<style\b|\sstyle=/i);
  for (const url of loaded) {
    assert.doesNotMatch(url, /^(?:[a-z][a-z\d+.-]*:|\/)/i, `${url} is not a relative path`);
    assert.ok(existsSync(fileURLToPath(new URL(url, site))), `${url} does not exist`);
  }
});

test('links within the page have a target', () => {
  for (const id of urls(html, /href="#([^"]+)"/g)) assert.ok(html.includes(`id="${id}"`), `#${id}`);
});

test('every download button points to the APK in the latest release', () => {
  const buttons = urls(html, /<a class="btn" href="([^"]*)"/g);
  assert.ok(buttons.length > 0);
  for (const url of buttons) {
    assert.equal(url, 'https://github.com/dev-marc/draf/releases/latest/download/draf.apk');
  }
});

test('shows the fingerprint of the real signing key', () => {
  const recorded = read('docker/android-build/signing-certificate.sha256', root).trim();
  assert.match(recorded, /^[0-9a-f]{64}$/);
  assert.deepEqual(html.match(/\b[0-9a-f]{64}\b/g), [recorded]);
});
