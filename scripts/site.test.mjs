// Checks the promises of the project website. Run: node --test scripts/site.test.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { fill, releaseValues, securityValues } from './build-site.mjs';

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
    { name: 'draf-0.12.cdx.json', digest: `sha256:${'e'.repeat(64)}` },
  ],
};
const finding = (change) =>
  ({ package: 'example-zip', version: '3.2.0', id: 'GHSA-aaaa-bbbb-cccc', severity: 'critical', ...change });
const report = {
  version: '0.12', date: '2027-01-11T04:20:00Z', packages: 412, blocking: [], minor: [], excepted: [], ownCode: { open: 0, blocking: 0 },
};
const page = (name, change) => fill(read(name), { ...releaseValues(release), ...securityValues({ ...report, ...change }, release) });
/** A result with something in every part. */
const result = {
  blocking: [finding()],
  excepted: [finding({ package: 'example-<b>', reason: 'Only "used" while <i>building</i> {{URL}}.', until: '2027-03-01' })],
  minor: [finding({ severity: 'low' }), finding({ severity: 'low', id: 'MAL-1<script>' })],
  ownCode: { open: 2, blocking: 0 },
};
/** The pages as visitors get them, with a made-up release. */
const html = page('index.html', result);
const install = page('install.html', result);
const pages = { 'index.html': html, 'install.html': install };
const css = read('site.css');
const urls = (text, pattern) => [...text.matchAll(pattern)].map((match) => match[1]);

test('contains only the expected files', () => {
  const files = readdirSync(site, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile());
  assert.deepEqual(files.map((entry) => entry.name).sort(), [
    'anton-400.woff2', 'anton-OFL.txt', 'archivo-400.woff2', 'archivo-800.woff2', 'archivo-OFL.txt',
    'icon.png', 'index.html', 'install.html', 'runner.png', 'site.css',
  ]);
});

test('contains no scripts, forms, embeds or inline handlers', () => {
  for (const text of Object.values(pages)) {
    assert.doesNotMatch(text, /<(script|iframe|object|embed|form|base|style)\b|[\s/"']on\w+\s*=|\sstyle\s*=|javascript:|http-equiv/i);
  }
});

test('mentions other hosts only in links that a visitor clicks', () => {
  for (const text of Object.values(pages)) {
    const rest = text.replace(/<a (?:class="btn" )?href="https:\/\/(?:(?:docs\.)?github\.com|developer\.android\.com|www\.samsung\.com)\/[^"]*">/g, '');
    assert.doesNotMatch(rest, /\/\/|data:/i);
  }
  assert.doesNotMatch(css, /\/\/|data:|@import|\\/i);
});

test('loads files that exist', () => {
  const loadedBy = (text) => [
    ...[...text.matchAll(/<link\b[^>]*>/g)].flatMap(([tag]) => urls(tag, /\shref="([^"]*)"/g)),
    ...urls(text, /<img\b[^>]*\ssrc="([^"]*)"/g),
  ];
  assert.deepEqual(loadedBy(html), ['icon.png', 'site.css', 'runner.png']);
  assert.deepEqual(loadedBy(install), ['icon.png', 'site.css']);
  const fonts = urls(css, /url\(\s*["']?([^"')]+)/g);
  assert.equal(fonts.length, 3);
  for (const url of [...loadedBy(html), ...fonts]) {
    assert.ok(existsSync(fileURLToPath(new URL(url, site))), `${url} does not exist`);
  }
});

test('links within and between the pages have a target', () => {
  for (const [name, text] of Object.entries(pages)) {
    for (const url of urls(text, /<a\b[^>]*\shref="([^"]*)"/g).filter((url) => !url.startsWith('https://'))) {
      const [path, id] = url.split('#');
      const target = pages[path === '' ? name : path === './' ? 'index.html' : path];
      assert.ok(target, `${url} in ${name} leads to no page`);
      if (id !== undefined) assert.ok(target.includes(`id="${id}"`), `${url} in ${name} has no target`);
    }
  }
});

test('every download button points to the APK in the latest release', () => {
  const apk = 'https://github.com/dev-marc/draf/releases/download/v0.12/draf-0.12.apk';
  for (const [text, buttons] of [[html, [apk, apk]], [install, [apk]]]) {
    assert.deepEqual(urls(text, /<a class="btn" href="([^"]*)"/g), buttons);
    assert.equal(text.match(/class\s*=\s*["']?[^"'>]*\bbtn\b/gi).length, buttons.length);
  }
});

test('keeps the install steps on the install page only, one click from every download button', () => {
  assert.doesNotMatch(html, /<ol\b/);
  assert.equal(html.match(/Download for Android<\/a>\s*<p class="how"><a href="install\.html">How to install Draf<\/a>/g).length, 2);
  const routes = ['normal', 'samsung', 'unverified'];
  assert.deepEqual(urls(install, /<li><a href="#(\w+)"><b>/g), routes);
  const sections = install.split(/<section id="/).slice(1);
  assert.deepEqual(sections.map((section) => section.split('"')[0]), [...routes, 'updates']);
  for (const section of sections.slice(0, 3)) assert.match(section, /<ol>/);
  assert.match(sections[2], /Most people do not need this now/);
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
  assert.match(install, /Version 0\.12\. Free\./);
  assert.match(install, /Open <b>draf-0\.12\.apk<\/b>/);
  for (const text of Object.values(pages)) assert.doesNotMatch(text, /[{}]|draf\.apk/);
});

test('refuses to publish a page for an incomplete release', () => {
  const [sum, apk, sbom] = release.assets;
  assert.throws(() => releaseValues({ ...release, tag_name: 'v0.13' }), /has no draf-0\.13\.apk/);
  assert.throws(() => releaseValues({ ...release, tag_name: 'v1.2.0' }), /not a version/);
  assert.throws(() => releaseValues({ ...release, assets: [sum] }), /has no draf-0\.12\.apk/);
  assert.throws(() => releaseValues({ ...release, assets: [{ ...apk, digest: null }] }), /no checksum/);
  assert.throws(() => securityValues(report, { ...release, assets: [sum, apk] }), /has no draf-0\.12\.cdx\.json/);
  assert.throws(() => securityValues({ ...report, version: '0.11' }, { ...release, assets: [sum, apk, sbom] }), /about 0\.11, not 0\.12/);
  assert.throws(() => fill('{{TYPO}}', releaseValues(release)), /Unknown placeholder/);
});

/** The visible text of the section with the security checks. */
const checks = (text) =>
  /<section id="security">.*?<\/section>/s.exec(text)[0].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').replaceAll(' .', '.');

test('shows a good result with its date, without a warning', () => {
  const text = checks(page('index.html'));
  assert.match(text, /Version 0\.12, last checked on 11 January 2027\./);
  assert.match(text, /My own code No open high or critical findings\. Checked with CodeQL/);
  assert.match(text, /No known high or critical vulnerabilities\. Checked with OSV-Scanner/);
  assert.match(text, /The app uses 412 packages/);
  assert.match(text, /less serious vulnerabilities There are none\./);
  assert.doesNotMatch(page('index.html'), /<h3>This version has/);
  assert.match(page('index.html'), /href="https:\/\/github\.com\/dev-marc\/draf\/releases\/download\/v0\.12\/draf-0\.12\.cdx\.json"/);
});

test('shows a bad result, exceptions and less serious vulnerabilities', () => {
  const text = checks(html);
  assert.match(text, /This version has a known serious vulnerability example-zip 3\.2\.0, critical\. GHSA-aaaa-bbbb-cccc/);
  assert.match(text, /1 known high or critical vulnerability, apart from 1 exception\. 2 less serious ones\./);
  assert.match(text, /2 open high or critical findings\. Details follow once a new version fixes them\./);
  assert.match(text, /Exception until 1 March 2027: Only/);
  assert.doesNotMatch(text, /There are none\./);
  assert.match(text, /Less serious: example-zip 3\.2\.0 \( GHSA-aaaa-bbbb-cccc , MAL-1/);
});

test('says what the map gives away, and never that Draf is secure', () => {
  assert.match(html, /OpenStreetMap can then see your IP address/);
  for (const text of [html, install, read('README.md', root), read('SECURITY.md', root)]) {
    assert.doesNotMatch(text, /\b(secure|safe)\b/i);
  }
});

test('builds the whole site with the release filled in on every page', () => {
  const folder = mkdtempSync(join(tmpdir(), 'draf-site-'));
  try {
    const input = join(folder, 'release.json');
    const security = join(folder, 'report.json');
    const output = join(folder, 'site');
    writeFileSync(input, JSON.stringify(release));
    writeFileSync(security, JSON.stringify({ ...report, ...result }));
    const build = spawnSync(process.execPath, [fileURLToPath(new URL('build-site.mjs', import.meta.url)), input, security, output], { encoding: 'utf8' });
    assert.equal(build.status, 0, build.stderr);
    assert.deepEqual(readdirSync(output, { recursive: true }).sort(), readdirSync(site, { recursive: true }).sort());
    for (const [name, text] of Object.entries(pages)) assert.equal(readFileSync(join(output, name), 'utf8'), text);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});
