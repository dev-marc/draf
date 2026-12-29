// Makes the badges in the README with the versions of Draf in Google Play. The website hosts them.
//   node scripts/badges.mjs <folder of the website>
// A job that sent a version links its deployment at GitHub to that release. A failed or skipped upload has no such link.
// So the last link tells the version, also after a release was deleted. See .docs/intents/intent-031-google-play-badges/.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

/** `sent` has the version that this same run just sent, because GitHub can record that a moment later. */
export const BADGES = [
  { file: 'closed-test.svg', label: 'Google Play closed test', environment: 'google-play-test', sent: 'CLOSED_TEST' },
  // The job of the store page has the same environment, but never a link to a release.
  { file: 'production.svg', label: 'Google Play production', environment: 'google-play', sent: 'PRODUCTION' },
];

const VERSION = /^\d+\.\d+\.\d+$/;

/** An old run that is started again must not bring back an older version. */
export function newest(...versions) {
  const known = versions.filter(Boolean);
  for (const version of known) if (!VERSION.test(version)) throw new Error('This is not a version, such as 1.3.8.');
  return known.sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).at(-1);
}

/** The version of the newest successful deployment that links to a release, or undefined. `get` asks GitHub. */
export async function lastSent(get, repository, environment) {
  const link = `https://github.com/${repository}/releases/tag/v`;
  for (let page = 1; ; page += 1) {
    const deployments = await get(`/repos/${repository}/deployments?environment=${environment}&per_page=100&page=${page}`);
    for (const { id } of deployments) {
      // A newer deployment makes this one inactive, but its earlier status stays in the list.
      const statuses = await get(`/repos/${repository}/deployments/${id}/statuses?per_page=100`);
      const url = statuses.find(({ state, environment_url: to }) => state === 'success' && to?.startsWith(link))?.environment_url;
      if (url && VERSION.test(url.slice(link.length))) return url.slice(link.length);
    }
    if (deployments.length < 100) return undefined;
  }
}

/** Looks like the badges of GitHub next to it. The texts are ours, so they need no escaping. */
export function badge(label, version) {
  const value = version ?? 'not yet';
  const widthOf = (text) => [...text].reduce((sum, letter) => sum + (letter === '.' ? 3.5 : 7), 0);
  const left = 154;
  const right = Math.ceil(widthOf(value)) + 16;
  const width = left + right;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="20" role="img" aria-label="${label}: ${value}">
<title>${label}: ${value}</title>
<clipPath id="r"><rect width="${width}" height="20" rx="3"/></clipPath>
<g clip-path="url(#r)"><rect width="${left}" height="20" fill="#24292e"/><rect x="${left}" width="${right}" height="20" fill="${version ? '#2c974b' : '#6a737d'}"/></g>
<g fill="#fff" font-family="DejaVu Sans,Verdana,Geneva,sans-serif" font-size="11" text-anchor="middle"><text x="${left / 2}" y="14">${label}</text><text x="${left + right / 2}" y="14">${value}</text></g>
</svg>
`;
}

/** Tests give their own environment and `fetch`. */
export async function main([site], env = process.env, fetch = globalThis.fetch) {
  const { GITHUB_REPOSITORY: repository, GH_TOKEN: token } = env;
  if (!site || !repository || !token) throw new Error('Use: node scripts/badges.mjs <folder of the website>, with GITHUB_REPOSITORY and GH_TOKEN.');
  const get = async (path) => {
    const response = await fetch(`https://api.github.com${path}`, {
      headers: { accept: 'application/vnd.github+json', authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(30_000),
    });
    // Never go on without an answer: the badge would say that there is no version.
    if (!response.ok) throw new Error(`GitHub does not tell which versions were sent (${response.status}).`);
    return response.json();
  };
  // Everything is known before anything is written.
  const images = [];
  for (const { file, label, environment, sent } of BADGES) {
    const version = newest(await lastSent(get, repository, environment), env[sent]);
    console.log(`${label}: ${version ?? 'not yet'}`);
    images.push([file, badge(label, version)]);
  }
  mkdirSync(join(site, 'badges'));
  for (const [file, image] of images) writeFileSync(join(site, 'badges', file), image);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await main(process.argv.slice(2));
  } catch (error) {
    console.error(`ERROR: ${error.message}`);
    process.exitCode = 1;
  }
}
