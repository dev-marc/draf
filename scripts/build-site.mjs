// Fills in the latest release and the results of its security checks on the project website.
//   node scripts/build-site.mjs <release.json> <report.json> <new folder>
// release.json is GitHub's answer to: gh api repos/dev-marc/draf/releases/latest
// report.json comes from: node scripts/security.mjs report
import { cpSync, existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const site = fileURLToPath(new URL('../src/site/', import.meta.url));

const longDate = (date) =>
  new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'Europe/Amsterdam' }).format(new Date(date));

/** The values of the placeholders. Throws if the release is not complete, so a wrong page is never published. */
export function releaseValues(release) {
  const version = /^v(\d+\.\d+)$/.exec(release.tag_name)?.[1];
  if (!version) throw new Error(`${release.tag_name} is not a version.`);
  const file = `draf-${version}.apk`;
  const asset = release.assets.find(({ name }) => name === file);
  if (!asset) throw new Error(`Release ${version} has no ${file}.`);
  const checksum = /^sha256:([0-9a-f]{64})$/.exec(asset.digest)?.[1];
  if (!checksum) throw new Error(`GitHub gives no checksum for ${file}.`);
  return {
    VERSION: version,
    DATE: longDate(release.published_at),
    FILE: file,
    URL: `https://github.com/dev-marc/draf/releases/download/v${version}/${file}`,
    CHECKSUM: checksum,
  };
}

const escape = (text) => String(text).replace(/[&<>"'{}]/g, (character) => `&#${character.codePointAt(0)};`);
const advisory = ({ id }) =>
  (/^GHSA(-[0-9a-z]{4}){3}$/.test(id) ? `<a href="https://github.com/advisories/${id}">${id}</a>` : escape(id));
const plural = (count, one, more) => `${count} ${count === 1 ? one : more}`;

/** The results of scripts/security.mjs as text for the page. Names and reasons are escaped. */
export function securityValues({ version, date, packages, blocking, excepted, minor, ownCode }, release) {
  const released = releaseValues(release).VERSION;
  if (version !== released) throw new Error(`The security report is about ${version}, not ${released}.`);
  const sbom = `draf-${version}.cdx.json`;
  if (!release.assets.some(({ name }) => name === sbom)) throw new Error(`Release ${version} has no ${sbom}.`);

  const title = (item) => `<b>${escape(item.package)} ${escape(item.version)}, ${escape(item.severity)}.</b> ${advisory(item)}`;
  const warning = [
    '      <div class="note warn">',
    `        <h3>This version has ${blocking.length === 1 ? 'a known serious vulnerability' : 'known serious vulnerabilities'}</h3>`,
    ...blocking.map((item) => `        <p>${title(item)}</p>`),
    '        <p>I am looking into what this means for Draf. Check here for a new version.</p>',
    '      </div>',
  ];
  const serious = blocking.length === 0
    ? 'No known high or critical vulnerabilities'
    : plural(blocking.length, 'known high or critical vulnerability', 'known high or critical vulnerabilities');
  const minorPackages = new Map();
  for (const item of minor) {
    const name = `${item.package} ${item.version}`;
    minorPackages.set(name, [...(minorPackages.get(name) ?? []), item]);
  }
  const details = [
    ...excepted.map((item) =>
      `<p>${title(item)}<br>Exception until ${longDate(`${item.until}T12:00:00Z`)}: ${escape(item.reason)}</p>`),
    minor.length > 0 && `<p class="muted">Less serious: ${[...minorPackages]
      .map(([name, items]) => `${escape(name)} (${items.map(advisory).join(', ')})`).join(', ')}.</p>`,
    excepted.length + minor.length === 0 && '<p>There are none.</p>',
  ].filter(Boolean);
  return {
    CHECKED: longDate(date),
    PACKAGE_COUNT: String(packages),
    SBOM_URL: `https://github.com/dev-marc/draf/releases/download/v${version}/${sbom}`,
    SECURITY_WARNING: blocking.length > 0 ? `${warning.join('\n')}\n` : '',
    SECURITY_OWN_CODE: ownCode.open === 0
      ? 'No open high or critical findings.'
      : `${plural(ownCode.open, 'open high or critical finding', 'open high or critical findings')}. Details follow once a new version fixes ${ownCode.open === 1 ? 'it' : 'them'}.`,
    SECURITY_PACKAGES: `${serious}${excepted.length > 0 ? `, apart from ${plural(excepted.length, 'exception', 'exceptions')}` : ''}.${
      minor.length > 0 ? ` ${plural(minor.length, 'less serious one', 'less serious ones')}.` : ''}`,
    SECURITY_DETAILS: details.map((line) => `        ${line}\n`).join(''),
  };
}

export function fill(html, values) {
  return html.replace(/\{\{(\w+)\}\}/g, (placeholder, name) => {
    if (!Object.hasOwn(values, name)) throw new Error(`Unknown placeholder ${placeholder}.`);
    return values[name];
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [input, security, output] = process.argv.slice(2);
  if (!output) throw new Error('Use: node scripts/build-site.mjs <release.json> <report.json> <new folder>');
  if (existsSync(output)) throw new Error(`${output} already exists.`);
  const release = JSON.parse(readFileSync(input, 'utf8'));
  const report = JSON.parse(readFileSync(security, 'utf8'));
  const values = { ...releaseValues(release), ...securityValues(report, release) };
  // Fill every page before writing anything, so a wrong placeholder leaves no half-built site.
  const pages = readdirSync(site).filter((name) => name.endsWith('.html'))
    .map((name) => [name, fill(readFileSync(join(site, name), 'utf8'), values)]);
  cpSync(site, output, { recursive: true });
  for (const [name, html] of pages) writeFileSync(join(output, name), html);
}
