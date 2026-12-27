// Checks the promises of the project website. Run: node --test scripts/site.test.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { fill, releaseValues } from './build-site.mjs';

const root = new URL('../', import.meta.url);
const site = new URL('src/site/', root);
const read = (path, base = site) => readFileSync(new URL(path, base), 'utf8');
const checksum = '0123456789abcdef'.repeat(4);
const release = {
  tag_name: 'v1.0.12',
  published_at: '2026-12-31T23:30:00Z',
  assets: [
    { name: 'draf-1.0.12.apk.sha256', digest: `sha256:${'f'.repeat(64)}` },
    { name: 'draf-1.0.12.apk', digest: `sha256:${checksum}` },
    { name: 'draf-1.0.12.cdx.json', digest: `sha256:${'e'.repeat(64)}` },
  ],
};
const page = (name) => fill(read(name), releaseValues(release));
/** The pages as visitors get them, with a made-up release. */
const html = page('index.html');
const install = page('install.html');
const htmlNl = page('nl/index.html');
const installNl = page('nl/install.html');
const pages = { 'index.html': html, 'install.html': install, 'nl/index.html': htmlNl, 'nl/install.html': installNl };
/** Each page with its counterpart in Dutch. */
const pairs = [['index.html', 'nl/index.html'], ['install.html', 'nl/install.html']];
/** The address of a page on the website. */
const address = (name) => `https://draf.run/${name.replace(/index\.html$/, '')}`;
/** The page that a link leads to, seen from the page it is on. */
const pageOf = (path, from) => new URL(path, address(from)).href;
const css = read('site.css');
const urls = (text, pattern) => [...text.matchAll(pattern)].map((match) => match[1]);

test('contains only the expected files', () => {
  const files = readdirSync(site, { recursive: true }).map((name) => name.replaceAll('\\', '/')).filter((name) => /\.\w+$/.test(name));
  assert.deepEqual(files.map((name) => name.replace('fonts/', '')).sort(), [
    'anton-400.woff2', 'anton-OFL.txt', 'archivo-400.woff2', 'archivo-800.woff2', 'archivo-OFL.txt',
    'icon.png', 'index.html', 'install.html', 'nl/index.html', 'nl/install.html', 'runner.png', 'site.css',
  ]);
});

test('contains no scripts, forms, embeds or inline handlers', () => {
  for (const text of Object.values(pages)) {
    assert.doesNotMatch(text, /<(script|iframe|object|embed|form|base|style)\b|[\s/"']on\w+\s*=|\sstyle\s*=|javascript:|http-equiv/i);
  }
});

test('mentions other hosts only in links that a visitor clicks', () => {
  for (const text of Object.values(pages)) {
    const rest = text.replace(/<a (?:class="(?:btn|btn line|read)" )?href="https:\/\/(?:(?:docs\.)?github\.com|developer\.android\.com|www\.samsung\.com|share\.draf\.run|www\.marcmathijssen\.nl)\/[^"]*"(?: hreflang="nl")?>/g, '')
      .replace(/<link rel="(?:canonical|alternate)"[^>]*>/g, '');
    assert.doesNotMatch(rest, /\/\/|data:/i);
  }
  assert.doesNotMatch(css, /\/\/|data:|@import|\\/i);
});

test('loads files that exist', () => {
  const loadedBy = (text) => [
    ...[...text.matchAll(/<link rel="(?!canonical|alternate)[^>]*>/g)].flatMap(([tag]) => urls(tag, /\shref="([^"]*)"/g)),
    ...urls(text, /<img\b[^>]*\ssrc="([^"]*)"/g),
  ];
  assert.deepEqual(loadedBy(html), ['icon.png', 'site.css', 'runner.png']);
  assert.deepEqual(loadedBy(install), ['icon.png', 'site.css']);
  assert.deepEqual(loadedBy(htmlNl), ['../icon.png', '../site.css', '../runner.png']);
  assert.deepEqual(loadedBy(installNl), ['../icon.png', '../site.css']);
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
      const target = pages[Object.keys(pages).find((other) => address(other) === pageOf(path, name))];
      assert.ok(target, `${url} in ${name} leads to no page`);
      if (id !== undefined) assert.ok(target.includes(`id="${id}"`), `${url} in ${name} has no target`);
    }
  }
});

test('every download button points to the APK in the latest release', () => {
  const apk = 'https://github.com/dev-marc/draf/releases/download/v1.0.12/draf-1.0.12.apk';
  for (const [text, buttons] of [[html, [apk, apk, apk]], [install, [apk]], [htmlNl, [apk, apk, apk]], [installNl, [apk]]]) {
    assert.deepEqual(urls(text, /<a class="btn" href="([^"]*)"/g), buttons);
    assert.equal(text.match(/class\s*=\s*["']?[^"'>]*\bbtn\b(?! line")/gi).length, buttons.length);
  }
});

test('keeps the install steps on the install page only, one click from every download button', () => {
  assert.doesNotMatch(html, /<ol\b/);
  assert.equal(html.match(/Download for Android<\/a>\s*<p class="how"><a href="install\.html">How to install Draf<\/a>/g).length, 2);
  assert.match(html, /<section id="test">[\s\S]*<a href="install\.html">Install Draf<\/a>[\s\S]*<section id="download">/);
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
  for (const text of [html, htmlNl]) assert.deepEqual(text.match(/\b[0-9a-f]{64}\b/gi), [checksum, recorded]);
});

test('shows the version, date and checksum of the latest release', () => {
  assert.equal(html.match(/1\.0\.12, released on 1 January 2027\./g).length, 1);
  assert.equal(htmlNl.match(/1\.0\.12, uitgebracht op 1 januari 2027\./g).length, 1);
  assert.match(html, /Version 1\.0\.12\. Free\./);
  for (const text of [htmlNl, installNl]) assert.match(text, /Versie 1\.0\.12\. Gratis\./);
  assert.match(installNl, /Open <b>draf-1\.0\.12\.apk<\/b>/);
  assert.match(html, new RegExp(`Checksum of draf-1\\.0\\.12\\.apk \\(SHA-256\\)</h3>\\s*<p><code>${checksum}</code>`));
  assert.match(install, /Version 1\.0\.12\. Free\./);
  assert.match(install, /Open <b>draf-1\.0\.12\.apk<\/b>/);
  for (const text of Object.values(pages)) assert.doesNotMatch(text, /[{}]|draf\.apk/);
});

test('refuses to publish a page for an incomplete release', () => {
  const [sum, apk] = release.assets;
  assert.throws(() => releaseValues({ ...release, tag_name: 'v1.0.13' }), /has no draf-1\.0\.13\.apk/);
  assert.throws(() => releaseValues({ ...release, tag_name: 'v1.2.0-test' }), /not a version/);
  assert.throws(() => releaseValues({ ...release, assets: [sum] }), /has no draf-1\.0\.12\.apk/);
  assert.throws(() => releaseValues({ ...release, assets: [{ ...apk, digest: null }] }), /no checksum/);
  // The website can be published again before 1.0.0 is released.
  assert.equal(releaseValues({ ...release, tag_name: 'v0.7', assets: [{ ...apk, name: 'draf-0.7.apk' }] }).VERSION, '0.7');
  assert.throws(() => fill('{{TYPO}}', releaseValues(release)), /Unknown placeholder/);
});

test('has no results of security checks', () => {
  for (const text of Object.values(pages)) {
    // How to report a problem is not a result.
    const rest = text.replace(/Did you find a security problem\? <a href="https:\/\/github\.com\/dev-marc\/draf\/security\/advisories\/new">Report it privately<\/a>|<a href="https:\/\/github\.com\/dev-marc\/draf\/security\/advisories\/new">Meld het privé<\/a>/, '');
    assert.doesNotMatch(rest, /id="security"|security (check|problem)|vulnerabilit|SBOM|CycloneDX|\.cdx\.json|CodeQL|OSV|GHSA|attestation|security\/advisories/i);
  }
});

test('the badges and the security policy lead to GitHub, not to the website', () => {
  const readme = read('README.md', root);
  const repository = 'https://github.com/dev-marc/draf';
  const badges = [...readme.matchAll(/^\[!\[(.+?)\]\((.+?)\)\]\((.+?)\)/gm)].map(([, ...parts]) => parts);
  assert.deepEqual(badges, [
    ['Own code', `${repository}/actions/workflows/own-code.yml/badge.svg?branch=main`, `${repository}/actions/workflows/own-code.yml`],
    ['Packages', `${repository}/actions/workflows/packages.yml/badge.svg?branch=main`, `${repository}/releases/latest`],
  ]);
  assert.ok(readme.includes(`(${repository}/actions/workflows/packages.yml)`));
  for (const text of [readme, read('SECURITY.md', root)]) assert.doesNotMatch(text, /draf\.run\/#security/);
});

test('says what the map gives away, and never that Draf is secure', () => {
  assert.match(html, /OpenStreetMap can then see your IP address/);
  assert.match(htmlNl, /OpenStreetMap ziet dan je IP-adres/);
  for (const text of [htmlNl, installNl]) assert.doesNotMatch(text, /\b(veilig|veiliger|veiligste)\b/i);
  for (const text of [html, install, read('README.md', root), read('SECURITY.md', root)]) {
    assert.doesNotMatch(text, /\b(secure|safe)\b/i);
  }
});

test('has everything in both languages, and each page links to its counterpart', () => {
  /** What must be the same: the order of elements, links, sections, ids and code. */
  const shape = (name) => {
    const text = pages[name];
    const tags = [...text.matchAll(/<(\w+)\b([^>]*)>/g)].filter(([tag]) => !/^<(link|b)\b|class="lang"/.test(tag));
    return tags.map(([, tag, rest]) => {
      const url = /\s(?:href|src)="([^"]*)"/.exec(rest)?.[1];
      const target = url && pageOf(url, name).replace('draf.run/nl/', 'draf.run/');
      return [tag, /\sid="([^"]*)"/.exec(rest)?.[1], /\sclass="([^"]*)"/.exec(rest)?.[1], target].join(' ');
    });
  };
  for (const [en, nl] of pairs) {
    assert.deepEqual(shape(nl), shape(en));
    assert.match(pages[en], /<html lang="en">/);
    assert.match(pages[nl], /<html lang="nl">/);
    for (const [name, other, language] of [[en, nl, 'nl'], [nl, en, 'en']]) {
      const [lang] = [...pages[name].matchAll(/<a class="lang" href="([^"]*)" lang="(\w+)" hreflang="(\w+)">(\w+)<\/a>/g)];
      assert.equal(pageOf(lang[1], name), address(other));
      assert.deepEqual(lang.slice(2), [language, language, language === 'nl' ? 'Nederlands' : 'English']);
      assert.ok(pages[name].includes(`<link rel="canonical" href="${address(name)}">`));
      for (const [code, page] of [['en', en], ['nl', nl]]) {
        assert.ok(pages[name].includes(`<link rel="alternate" hreflang="${code}" href="${address(page)}">`));
      }
    }
  }
});

test('tells what may come later as a plan, and links to the story and the form for testers', () => {
  const form = read('.github/ISSUE_TEMPLATE/tester-report.yml', root);
  for (const [text, plan] of [[html, /None of this is in Draf yet/], [htmlNl, /Niets hiervan zit al in Draf/]]) {
    const roadmap = /<section id="roadmap">[\s\S]*?<\/section>/.exec(text)[0];
    assert.match(roadmap, plan);
    assert.equal(roadmap.match(/<dt>/g).length, 2);
    assert.doesNotMatch(roadmap, /back-?up|image|afbeelding/i);
    assert.doesNotMatch(text.replace(roadmap, ''), /heart rate|hartslag|statistics on|gebruiksstatistieken/i);
    assert.ok(text.includes('href="https://www.marcmathijssen.nl/2026/12/25/draf/"'));
    assert.ok(text.includes('href="https://github.com/dev-marc/draf/issues/new?template=tester-report.yml"'));
  }
  assert.match(html, /Read how Draf started \(in Dutch\)/);
  assert.match(form, /real routes, GPX files, exports or links to shared runs/);
  assert.match(form, /SECURITY\.md/);
});

test('calls the file with all runs an export, and only the online one a backup', () => {
  for (const text of Object.values(pages)) {
    const rest = text.replace(/cloud ?back-?up|(without a|zonder) back-?up (or|of) export/gi, '');
    assert.doesNotMatch(rest, /back-?up/i);
  }
  for (const text of [html, htmlNl]) assert.match(text, /<h3>(Encrypted cloud backup|Versleutelde cloudback-up)<\/h3>/);
});

test('builds the whole site with the release filled in on every page', () => {
  const folder = mkdtempSync(join(tmpdir(), 'draf-site-'));
  try {
    const input = join(folder, 'release.json');
    const output = join(folder, 'site');
    // Without an SBOM: the website does not depend on the security checks.
    writeFileSync(input, JSON.stringify({ ...release, assets: release.assets.slice(0, 2) }));
    const build = spawnSync(process.execPath, [fileURLToPath(new URL('build-site.mjs', import.meta.url)), input, output], { encoding: 'utf8' });
    assert.equal(build.status, 0, build.stderr);
    assert.deepEqual(readdirSync(output, { recursive: true }).sort(), readdirSync(site, { recursive: true }).sort());
    for (const [name, text] of Object.entries(pages)) assert.equal(readFileSync(join(output, name), 'utf8'), text);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});
