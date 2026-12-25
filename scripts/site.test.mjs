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

test('contains only the expected files', () => {
  const files = readdirSync(site, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile());
  assert.deepEqual(files.map((entry) => entry.name).sort(), [
    'anton-400.woff2', 'anton-OFL.txt', 'archivo-400.woff2', 'archivo-800.woff2', 'archivo-OFL.txt',
    'icon.png', 'index.html', 'runner.png', 'site.css',
  ]);
});

test('contains no scripts, forms, embeds or inline handlers', () => {
  assert.doesNotMatch(html, /<(script|iframe|object|embed|form|base|style)\b|[\s/"']on\w+\s*=|\sstyle\s*=|javascript:|http-equiv/i);
});

test('mentions other hosts only in links that a visitor clicks', () => {
  const rest = html.replace(/<a (?:class="btn" )?href="https:\/\/(?:docs\.)?github\.com\/[^"]*">/g, '');
  assert.doesNotMatch(rest, /\/\/|data:/i);
  assert.doesNotMatch(css, /\/\/|data:|@import|\\/i);
});

test('loads files that exist', () => {
  const loaded = [
    ...[...html.matchAll(/<link\b[^>]*>/g)].flatMap(([tag]) => urls(tag, /\shref="([^"]*)"/g)),
    ...urls(html, /<img\b[^>]*\ssrc="([^"]*)"/g),
    ...urls(css, /url\(\s*["']?([^"')]+)/g),
  ];
  assert.equal(loaded.length, 6);
  for (const url of loaded) {
    assert.ok(existsSync(fileURLToPath(new URL(url, site))), `${url} does not exist`);
  }
});

test('links within the page have a target', () => {
  for (const id of urls(html, /href="#([^"]+)"/g)) assert.ok(html.includes(`id="${id}"`), `#${id}`);
});

test('every download button points to the APK in the latest release', () => {
  const apk = 'https://github.com/dev-marc/draf/releases/latest/download/draf.apk';
  assert.deepEqual(urls(html, /<a class="btn" href="([^"]*)"/g), [apk, apk]);
  assert.equal(html.match(/class\s*=\s*["']?[^"'>]*\bbtn\b/gi).length, 2);
});

test('shows the fingerprint of the real signing key', () => {
  const recorded = read('docker/android-build/signing-certificate.sha256', root).trim();
  assert.match(recorded, /^[0-9a-f]{64}$/);
  assert.deepEqual(html.match(/\b[0-9a-f]{64}\b/gi), [recorded]);
});
