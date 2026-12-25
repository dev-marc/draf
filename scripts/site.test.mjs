// Checks the promises of the project website. Run: node --test scripts/site.test.mjs
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { fill, releaseValues } from './build-site.mjs';

const root = new URL('../', import.meta.url);
const site = new URL('src/site/', root);
const read = (path, base = site) => readFileSync(new URL(path, base), 'utf8');
const checksum = '0123456789abcdef'.repeat(4);
const release = {
  tag_name: 'v0.12',
  published_at: '2026-12-31T23:30:00Z',
  assets: [
    { name: 'draf-0.12.apk.sha256', digest: `sha256:${'f'.repeat(64)}` },
    { name: 'draf-0.12.apk', digest: `sha256:${checksum}` },
  ],
};
/** The page as visitors get it, with a made-up release. */
const html = fill(read('index.html'), releaseValues(release));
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
  const apk = 'https://github.com/dev-marc/draf/releases/download/v0.12/draf-0.12.apk';
  assert.deepEqual(urls(html, /<a class="btn" href="([^"]*)"/g), [apk, apk]);
  assert.equal(html.match(/class\s*=\s*["']?[^"'>]*\bbtn\b/gi).length, 2);
});

test('shows the fingerprint of the real signing key', () => {
  const recorded = read('docker/android-build/signing-certificate.sha256', root).trim();
  assert.match(recorded, /^[0-9a-f]{64}$/);
  assert.deepEqual(html.match(/\b[0-9a-f]{64}\b/gi), [checksum, recorded]);
});

test('shows the version, date and checksum of the latest release', () => {
  assert.equal(html.match(/0\.12, released on 1 January 2027\./g).length, 1);
  assert.match(html, /Version 0\.12\. Free\./);
  assert.match(html, new RegExp(`Checksum of draf-0\\.12\\.apk \\(SHA-256\\)</h3>\\s*<p><code>${checksum}</code>`));
  assert.doesNotMatch(html, /[{}]|draf\.apk/);
});

test('refuses to publish a page for an incomplete release', () => {
  const [sum, apk] = release.assets;
  assert.throws(() => releaseValues({ ...release, tag_name: 'v0.13' }), /has no draf-0\.13\.apk/);
  assert.throws(() => releaseValues({ ...release, tag_name: 'v1.2.0' }), /not a version/);
  assert.throws(() => releaseValues({ ...release, assets: [sum] }), /has no draf-0\.12\.apk/);
  assert.throws(() => releaseValues({ ...release, assets: [{ ...apk, digest: null }] }), /no checksum/);
  assert.throws(() => fill('{{TYPO}}', releaseValues(release)), /Unknown placeholder/);
});
