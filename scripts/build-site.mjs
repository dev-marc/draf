// Fills in the latest release on the project website.
//   node scripts/build-site.mjs <release.json> <new folder>
// release.json is GitHub's answer to: gh api repos/dev-marc/draf/releases/latest
import { cpSync, existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const site = fileURLToPath(new URL('../src/site/', import.meta.url));

const longDate = (date, locale) =>
  new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeZone: 'Europe/Amsterdam' }).format(new Date(date));

/** The values of the placeholders. Releases before 1.0.0 have two numbers: 0.7. Throws if the release is not complete, so a wrong page is never published. */
export function releaseValues(release) {
  const version = /^v(\d+\.\d+(?:\.\d+)?)$/.exec(release.tag_name)?.[1];
  if (!version) throw new Error(`${release.tag_name} is not a version.`);
  const file = `draf-${version}.apk`;
  const asset = release.assets.find(({ name }) => name === file);
  if (!asset) throw new Error(`Release ${version} has no ${file}.`);
  const checksum = /^sha256:([0-9a-f]{64})$/.exec(asset.digest)?.[1];
  if (!checksum) throw new Error(`GitHub gives no checksum for ${file}.`);
  return {
    VERSION: version,
    DATE: longDate(release.published_at, 'en-GB'),
    DATE_NL: longDate(release.published_at, 'nl-NL'),
    FILE: file,
    URL: `https://github.com/dev-marc/draf/releases/download/v${version}/${file}`,
    CHECKSUM: checksum,
  };
}

export function fill(html, values) {
  return html.replace(/\{\{(\w+)\}\}/g, (placeholder, name) => {
    if (!Object.hasOwn(values, name)) throw new Error(`Unknown placeholder ${placeholder}.`);
    return values[name];
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [input, output] = process.argv.slice(2);
  if (!output) throw new Error('Use: node scripts/build-site.mjs <release.json> <new folder>');
  if (existsSync(output)) throw new Error(`${output} already exists.`);
  const values = releaseValues(JSON.parse(readFileSync(input, 'utf8')));
  // Fill every page before writing anything, so a wrong placeholder leaves no half-built site.
  const pages = readdirSync(site, { recursive: true }).filter((name) => name.endsWith('.html'))
    .map((name) => [name, fill(readFileSync(join(site, name), 'utf8'), values)]);
  cpSync(site, output, { recursive: true });
  for (const [name, html] of pages) writeFileSync(join(output, name), html);
}
