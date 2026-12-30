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
const privacy = page('privacy.html');
const privacyNl = page('nl/privacy.html');
const waarom = page('nl/waarom.html');
const pages = { 'index.html': html, 'install.html': install, 'nl/index.html': htmlNl, 'nl/install.html': installNl,
  'privacy.html': privacy, 'nl/privacy.html': privacyNl, 'nl/waarom.html': waarom };
/** Each page with its counterpart in Dutch. */
const pairs = [['index.html', 'nl/index.html'], ['install.html', 'nl/install.html'], ['privacy.html', 'nl/privacy.html']];
/** The address of a page on the website. */
const address = (name) => `https://draf.run/${name.replace(/index\.html$/, '').replace('waarom.html', 'waarom')}`;
/** The page that a link leads to, seen from the page it is on. */
const pageOf = (path, from) => new URL(path, address(from)).href;
const css = read('site.css');
const urls = (text, pattern) => [...text.matchAll(pattern)].map((match) => match[1]);

test('contains only the expected files', () => {
  const files = readdirSync(site, { recursive: true }).map((name) => name.replaceAll('\\', '/')).filter((name) => /\.\w+$/.test(name));
  assert.deepEqual(files.map((name) => name.replace('fonts/', '')).sort(), [
    'anton-400.woff2', 'anton-OFL.txt', 'archivo-400.woff2', 'archivo-800.woff2', 'archivo-OFL.txt',
    'icon.png', 'index.html', 'install.html', 'nl/index.html', 'nl/install.html', 'nl/privacy.html', 'nl/waarom.html',
    'preview-en.png', 'preview-nl.png', 'privacy.html', 'runner.jpg', 'site.css',
  ]);
});

test('contains no scripts, forms, embeds or inline handlers', () => {
  for (const text of Object.values(pages)) {
    assert.doesNotMatch(text, /<(script|iframe|object|embed|form|base|style)\b|[\s/"']on\w+\s*=|\sstyle\s*=|javascript:|http-equiv/i);
  }
});

test('mentions other hosts only in links that a visitor clicks', () => {
  for (const text of Object.values(pages)) {
    const rest = text.replace(/<a (?:class="(?:btn|btn line|read)" )?href="https:\/\/(?:(?:docs\.)?github\.com|developer\.android\.com|www\.samsung\.com|www\.marcmathijssen\.nl)\/[^"]*"(?: hreflang="nl")?>/g, '')
      .replace(/<link rel="(?:canonical|alternate)"[^>]*>/g, '')
      // Only read by other websites. See the test about previews.
      .replace(/<meta property="og:(?:url|image)"[^>]*>/g, '');
    assert.doesNotMatch(rest, /\/\/|data:/i);
  }
  assert.doesNotMatch(css, /\/\/|data:|@import|\\/i);
});

test('loads files that exist', () => {
  const loadedBy = (text) => [
    ...[...text.matchAll(/<link rel="(?!canonical|alternate)[^>]*>/g)].flatMap(([tag]) => urls(tag, /\shref="([^"]*)"/g)),
    ...urls(text, /<img\b[^>]*\ssrc="([^"]*)"/g),
  ];
  assert.deepEqual(loadedBy(html), ['icon.png', 'site.css', 'runner.jpg']);
  assert.deepEqual(loadedBy(install), ['icon.png', 'site.css']);
  assert.deepEqual(loadedBy(htmlNl), ['../icon.png', '../site.css', '../runner.jpg']);
  assert.deepEqual(loadedBy(waarom), ['../icon.png', '../site.css', '../runner.jpg']);
  assert.deepEqual(loadedBy(privacy), ['icon.png', 'site.css']);
  for (const text of [installNl, privacyNl]) assert.deepEqual(loadedBy(text), ['../icon.png', '../site.css']);
  const fonts = urls(css, /url\(\s*["']?([^"')]+)/g);
  assert.equal(fonts.length, 3);
  for (const url of [...loadedBy(html), ...fonts]) {
    assert.ok(existsSync(fileURLToPath(new URL(url, site))), `${url} does not exist`);
  }
});

test('links within and between the pages have a target', () => {
  for (const [name, text] of Object.entries(pages)) {
    for (const url of urls(text, /<a\b[^>]*\shref="([^"]*)"/g).filter((url) => !/^(https:\/\/|mailto:)/.test(url))) {
      const [path, id] = url.split('#');
      const target = pages[Object.keys(pages).find((other) => address(other) === pageOf(path, name))];
      assert.ok(target, `${url} in ${name} leads to no page`);
      if (id !== undefined) assert.ok(target.includes(`id="${id}"`), `${url} in ${name} has no target`);
    }
  }
});

test('the download button is on the install page only, and points to the APK in the latest release', () => {
  const apk = 'https://github.com/dev-marc/draf/releases/download/v1.0.12/draf-1.0.12.apk';
  for (const [name, text] of Object.entries(pages)) {
    assert.deepEqual(urls(text, /href="([^"]*\.apk)"/g), name.endsWith('install.html') ? [apk] : [], name);
    // The app bundle is only for the Play Console.
    assert.doesNotMatch(text, /\.aab/);
  }
});

const mail = /^mailto:marcmathijssen%2Bdraf@gmail\.com\?subject=(Beta%20tester|B%C3%A8tatester)$/;
test('the homepage leads to the install page, and to an email for beta testers', () => {
  for (const [text, words] of [[html, ['Install Draf', 'Become a beta tester', 'Send an email', 'Report what you found']],
    [htmlNl, ['Installeer Draf', 'Word bètatester', 'Stuur een mailtje', 'Meld wat je vond']]]) {
    const buttons = [...text.matchAll(/<a class="btn(?: line)?" href="([^"]*)">([^<]*)<\/a>/g)].map(([, url, label]) => [label, url]);
    assert.deepEqual(buttons.map(([label]) => label), words);
    assert.equal(buttons[0][1], 'install.html');
    assert.match(buttons[1][1], mail);
    assert.match(buttons[2][1], mail);
    assert.equal(buttons[3][1], 'https://github.com/dev-marc/draf/issues');
    assert.doesNotMatch(text, /id="(privacy|download|checksum)"/);
  }
});

test('says first that privacy comes first, and that Draf is free only in small print and as the last feature', () => {
  for (const [text, slogan, free] of [[html, 'The privacy-first activity tracker', /\bfree\b/gi], [htmlNl, 'De privacy-first activity tracker', /\bgratis\b/gi]]) {
    const main = text.slice(text.indexOf('<main'));
    assert.match(main, new RegExp(`^<main id="main">\\s*<div class="wrap hero">\\s*<div>\\s*<p class="kick">${slogan}</p>`));
    assert.match(text, new RegExp(`<title>Draf: ${slogan[0].toLowerCase()}${slogan.slice(1)}</title>`));
    assert.equal(main.match(free).length, 3);
    assert.match(main, /<p class="under muted small">(Free, and I plan to keep it that way|Gratis, en dat wil ik zo houden)\./);
    const last = [...main.matchAll(/<div class="feature">\s*<h3>([^<]*)<\/h3>/g)].at(-1)[1];
    assert.match(last, /^(Free|Gratis)$/);
  }
});

test('has all ways to install on the install page, first the APK and then Google Play', () => {
  for (const text of [html, htmlNl, privacy, privacyNl]) assert.doesNotMatch(text, /<ol\b/);
  assert.equal(waarom.match(/<ol\b/g).length, 1);
  for (const text of [install, installNl]) {
    assert.deepEqual(urls(text, /<li><a href="#([\w-]+)"><b>/g), ['normal', 'google-play']);
    const sections = text.split(/<section id="/).slice(1);
    assert.deepEqual(sections.map((section) => section.split('"')[0]), ['normal', 'samsung', 'unverified', 'check', 'updates', 'google-play']);
    for (const i of [0, 1, 2, 5]) assert.match(sections[i], /<ol>/);
    assert.match(sections[2], /Most people do not need this now|De meeste mensen hebben dit nu niet nodig/);
    assert.match(sections[4], /Do not uninstall Draf without a backup or export|Verwijder Draf niet zonder back-up of export/);
    // Google's rules can change, and could not be checked.
    assert.doesNotMatch(sections[5], /\d+ (testers|days|dagen)/);
    assert.equal(urls(text, /href="(mailto:[^"]*)"/g).filter((url) => mail.test(url)).length, 2);
  }
});

test('shows the fingerprint of the real signing key', () => {
  const recorded = read('docker/android-build/signing-certificate.sha256', root).trim();
  assert.match(recorded, /^[0-9a-f]{64}$/);
  for (const text of [install, installNl]) assert.deepEqual(text.match(/\b[0-9a-f]{64}\b/gi), [checksum, recorded]);
});

test('shows the version, date and checksum of the latest release', () => {
  assert.match(install, /Version 1\.0\.12, released on 1 January 2027\. Free\./);
  assert.match(installNl, /Versie 1\.0\.12, uitgebracht op 1 januari 2027\. Gratis\./);
  for (const text of [install, installNl]) {
    assert.match(text, /Open <b>draf-1\.0\.12\.apk<\/b>/);
    assert.match(text, new RegExp(`(Checksum of|Controlegetal van) draf-1\\.0\\.12\\.apk \\(SHA-256\\)</h3>\\s*<p><code>${checksum}</code>`));
  }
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
    assert.doesNotMatch(text, /id="security"|security (check|problem)|vulnerabilit|SBOM|CycloneDX|\.cdx\.json|CodeQL|OSV|GHSA|attestation|security\/advisories/i);
  }
});

test('the badges and the security policy lead to GitHub, not to the website', () => {
  const readme = read('README.md', root);
  const repository = 'https://github.com/dev-marc/draf';
  // One for each workflow that publishes or scans.
  const badges = [...readme.matchAll(/^\[!\[(.+?)\]\((.+?)\)\]\((.+?)\)$/gm)].map(([, ...parts]) => parts);
  const workflow = (file) => `${repository}/actions/workflows/${file}`;
  assert.deepEqual(badges, [
    ['Publish Play Store (alpha)', `${workflow('publish-play-store-alpha.yml')}/badge.svg?branch=main`, workflow('publish-play-store-alpha.yml')],
    ['Publish Cloud API', `${workflow('publish-cloud-api.yml')}/badge.svg?branch=main`, workflow('publish-cloud-api.yml')],
    ['Publish Project Website', `${workflow('publish-project-website.yml')}/badge.svg?branch=main`, workflow('publish-project-website.yml')],
    ['Security Scan Code', `${workflow('security-scan-code.yml')}/badge.svg?branch=main`, workflow('security-scan-code.yml')],
    ['Security Scan Packages', `${workflow('security-scan-packages.yml')}/badge.svg?branch=main`, `${repository}/releases/latest`],
  ]);
  assert.doesNotMatch(readme, /draf\.run\/badges/);
  assert.ok(readme.includes(`(${workflow('security-scan-packages.yml')})`));
  // The badge has the name of the workflow.
  for (const [name, image] of badges) {
    const file = /workflows\/([\w-]+\.yml)/.exec(image)[1];
    assert.ok(read(`.github/workflows/${file}`, root).includes(`\nname: ${name}\n`), name);
  }
  for (const text of [readme, read('SECURITY.md', root)]) assert.doesNotMatch(text, /draf\.run\/#security/);
});

test('the page of the QR code keeps its address, names no other apps, and ends with three ways to help', () => {
  // It is printed. GitHub Pages serves nl/waarom.html as nl/waarom.
  assert.ok(waarom.includes('<link rel="canonical" href="https://draf.run/nl/waarom">'));
  assert.match(waarom, /<html lang="nl">/);
  assert.doesNotMatch(waarom, /strava|polar|garmin|nike|runkeeper/i);
  const sections = [...waarom.matchAll(/<section[^>]* id="([\w-]+)">/g)].map(([, id]) => id);
  assert.deepEqual(sections, ['waarom', 'privacy', 'hoe', 'app', 'meedoen']);
  const help = [...waarom.slice(waarom.indexOf('id="meedoen"')).matchAll(/<h3>([^<]+)<\/h3>[^]*?<a class="btn[^"]*" href="([^"]+)"/g)].map(([, title, url]) => [title, url]);
  assert.deepEqual(help.map(([title]) => title), ['1. Word bètatester', '2. Installeer Draf zelf', '3. Bouw mee']);
  assert.match(help[0][1], mail);
  assert.deepEqual([help[1][1], help[2][1]], ['install.html', 'https://github.com/dev-marc/draf']);
});

test('says what the map gives away, and never that Draf is secure', () => {
  assert.match(privacy, /OpenStreetMap, which can then see your IP address/);
  assert.match(privacyNl, /OpenStreetMap, dat dan je IP-adres kan zien/);
  for (const text of [htmlNl, installNl, privacyNl, waarom]) assert.doesNotMatch(text, /\b(veilig|veiliger|veiligste)\b/i);
  for (const text of [html, privacy, read('README.md', root), read('SECURITY.md', root)]) assert.doesNotMatch(text, /\b(secure|safe)\b/i);
  assert.doesNotMatch(install.replace('Make a backup or export first, to be safe.', ''), /\b(secure|safe)\b/i);
});

test('the privacy page says that the runner chooses what to share, and is in the menu and the footer of every page', () => {
  assert.match(privacy, /<h3>You choose what you share<\/h3>/);
  assert.match(privacyNl, /<h3>Je kiest zelf wat je deelt<\/h3>/);
  for (const text of [privacy, privacyNl]) assert.equal(text.match(/<h2>/g).length, 7);
  for (const text of Object.values(pages)) {
    assert.match(/<nav>[\s\S]*<\/nav>/.exec(text)[0], /<a href="privacy\.html">Privacy<\/a>/);
    assert.match(/<footer>[\s\S]*<\/footer>/.exec(text)[0], /<a href="privacy\.html">Privacy<\/a>/);
    // Sharing with a link is gone since 1.4.0.
    assert.doesNotMatch(text, /share\.draf\.run|send a link that|stuur een link die|shared activit|gedeelde activiteit/i);
  }
});

test('has a preview for social media on every page, in its own language', () => {
  for (const [name, text] of Object.entries(pages)) {
    const language = name.startsWith('nl/') ? 'nl' : 'en';
    const tags = Object.fromEntries([...text.matchAll(/<meta (?:property|name)="((?:og|twitter):[\w:]+)" content="([^"]*)">/g)].map(([, key, value]) => [key, value]));
    assert.deepEqual({ ...tags, 'og:image:alt': undefined }, {
      'og:type': 'website', 'og:site_name': 'Draf', 'og:locale': language === 'nl' ? 'nl_NL' : 'en_GB', 'og:url': address(name),
      'og:title': /<title>(.*)<\/title>/.exec(text)[1], 'og:description': /<meta name="description" content="([^"]*)">/.exec(text)[1],
      'og:image': `https://draf.run/preview-${language}.png`, 'og:image:type': 'image/png', 'og:image:width': '1200', 'og:image:height': '630',
      'og:image:alt': undefined, 'twitter:card': 'summary_large_image',
    });
    assert.match(tags['og:image:alt'], language === 'nl' ? /^Jouw activiteit .* de privacy-first activity tracker\.$/ : /^Your activity .* the privacy-first activity tracker\.$/);
  }
  const all = Object.values(pages).map((text) => /<meta name="description" content="([^"]*)">/.exec(text)[1]);
  assert.equal(new Set(all).size, all.length);
  for (const language of ['en', 'nl']) {
    const image = readFileSync(new URL(`preview-${language}.png`, site));
    assert.equal(image.subarray(1, 4).toString(), 'PNG');
    assert.deepEqual([image.readUInt32BE(16), image.readUInt32BE(20)], [1200, 630]);
    assert.ok(image.length <= 300 * 1024);
  }
});

test('has everything in both languages, and each page links to its counterpart', () => {
  /** What must be the same: the order of elements, links, sections, ids and code. */
  const shape = (name) => {
    const text = pages[name];
    const tags = [...text.matchAll(/<(\w+)\b([^>]*)>/g)].filter(([tag]) => !/^<(link|b|meta)\b|hreflang=/.test(tag));
    return tags.map(([, tag, rest]) => {
      // The subject of an email is translated.
      const url = /\s(?:href|src)="([^"]*)"/.exec(rest)?.[1].replace(/\?subject=.*/, '');
      const target = url && pageOf(url, name).replace('draf.run/nl/', 'draf.run/');
      return [tag, /\sid="([^"]*)"/.exec(rest)?.[1], /\sclass="([^"]*)"/.exec(rest)?.[1], target].join(' ');
    });
  };
  for (const [en, nl] of pairs) {
    assert.deepEqual(shape(nl), shape(en));
    assert.match(pages[en], /<html lang="en">/);
    assert.match(pages[nl], /<html lang="nl">/);
    for (const [name, other, language] of [[en, nl, 'nl'], [nl, en, 'en']]) {
      const flags = [...pages[name].matchAll(/<a href="([^"]*)"( aria-current="page")? lang="(\w+)" hreflang="\w+" aria-label="(\w+)"><svg [\s\S]*?<\/svg>(\w+)<\/a>/g)]
        .map(([, url, current, code, label, text]) => [pageOf(url, name), Boolean(current), code, label, text]);
      assert.deepEqual(flags, [
        [address(en), language !== 'en', 'en', 'English', 'EN'], [address(nl), language !== 'nl', 'nl', 'Nederlands', 'NL'],
      ]);
      assert.ok(address(other) !== address(name));
      assert.ok(pages[name].includes(`<link rel="canonical" href="${address(name)}">`));
      for (const [code, page] of [['en', en], ['nl', nl]]) {
        assert.ok(pages[name].includes(`<link rel="alternate" hreflang="${code}" href="${address(page)}">`));
      }
    }
  }
});

test('has a menu button for phones on every page, right before the menu', () => {
  for (const [name, text] of Object.entries(pages)) {
    // The style opens the menu that comes right after the button, so there is no script.
    assert.match(text, /<details class="menu"><summary aria-label="Menu"><svg [^>]*aria-hidden="true">[\s\S]*?<\/svg><\/summary><\/details>\s*<nav>/, name);
    assert.equal(/<nav>[\s\S]*<\/nav>/.exec(text)[0].match(/<a /g).length, name === 'nl/waarom.html' ? 5 : 7, name);
  }
  assert.match(css, /nav\{display:none\}\.menu\[open\]\+nav\{display:flex/);
});

test('shows the activity list first, and the recording screen at what Draf does', () => {
  for (const [text, list, pause] of [[html, 'Activities', 'Pause'], [htmlNl, 'Activiteiten', 'Pauze']]) {
    assert.equal(text.match(/<div class="map">/g).length, 1);
    const [hero, features] = [text.slice(text.indexOf('<main'), text.indexOf('<section')), /<section id="features">[\s\S]*?<\/section>/.exec(text)[0]];
    assert.ok(hero.includes(`>${list}</span>`) && !hero.includes(`>${pause}</span>`));
    assert.ok(features.includes('<div class="map">') && features.match(/class="d s44"/g).length === 4);
    assert.ok(features.includes(`>${pause}</span>`) && !features.includes(`>${list}</span>`));
  }
});

test('has a roadmap without promises, and links to the story', () => {
  const form = read('.github/ISSUE_TEMPLATE/tester-report.yml', root);
  for (const [text, reservation] of [[html, /This roadmap has no dates or promises\. None of this is in Draf yet\./],
    [htmlNl, /Deze roadmap heeft geen data of beloftes\. Niets hiervan zit al in Draf\./]]) {
    const roadmap = /<section id="roadmap">[\s\S]*?<\/section>/.exec(text)[0];
    assert.match(roadmap, reservation);
    assert.match(roadmap, /<h2>Roadmap<\/h2>/);
    assert.match(/<nav>[\s\S]*<\/nav>/.exec(text)[0], /<a href="\.\/#roadmap">Roadmap<\/a>/);
    assert.doesNotMatch(text, />(Plans|Plannen)<|These are plans|Dit zijn plannen/);
    assert.equal(roadmap.match(/<dt>/g).length, 4);
    assert.match(roadmap, /Garmin (and|en) Wear OS/);
    assert.match(roadmap, /Strava in (English|het Engels)<\/dt>\s*<dd>[^<]*(a beta|bèta)\./);
    assert.doesNotMatch(roadmap, /back-?up|image|afbeelding/i);
    assert.doesNotMatch(text.replace(roadmap, ''), /heart rate|hartslag|statistics on|gebruiksstatistieken|Garmin|Strava|Wear OS/i);
    assert.ok(text.includes('href="https://www.marcmathijssen.nl/2026/12/25/draf/"'));
  }
  assert.match(html, /Read how Draf started \(in Dutch\)/);
  assert.match(form, /real routes, GPX files or exports/);
  assert.match(form, /SECURITY\.md/);
});

test('calls the file with all runs an export, and only the online one a backup', () => {
  // The page of the QR code explains the cloud backup in plain words.
  for (const text of Object.values(pages).filter((text) => text !== waarom)) {
    const rest = text.replace(/cloud ?back-?up|(without a|zonder|make a|eerst een) back-?up (or|of) export|put the backup back|de back-up niet kan terugzetten/gi, '');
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
