// Reads and checks the store page of Google Play in src/store/. See docker/android-build/README.md.
//   node scripts/store.mjs check <folder>            checks a store page with its drawn images against Google's rules
//   node scripts/store.mjs check-release             checks src/store/, and that the release notes are not those of the version before
//   node scripts/store.mjs comment <before> <after>  prints what differs between two store pages, for the comment on a pull request
// scripts/store-images.mjs draws the screenshots, so src/store/ does not have them.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expired } from './version.mjs';

export const FOLDER = 'src/store';
/** The folders are named like the languages of Google Play. */
export const LANGUAGES = { 'en-US': 'English', 'nl-NL': 'Dutch' };
const MB = 1024 * 1024;

/** Most characters that Google accepts. */
export const TEXTS = {
  'title.txt': { field: 'title', name: 'title', max: 30 },
  'short-description.txt': { field: 'shortDescription', name: 'short description', max: 80 },
  'full-description.txt': { field: 'fullDescription', name: 'full description', max: 4000 },
  'release-notes.txt': { field: 'releaseNotes', name: 'release notes', max: 500 },
};

/** One image for each language. The icon is the same for all of them. */
const SINGLE = {
  'icon.png': { type: 'icon', name: 'icon', width: 512, height: 512, bytes: MB },
  'feature-graphic.png': { type: 'featureGraphic', name: 'feature graphic', width: 1024, height: 500, bytes: 15 * MB },
};
/** Folders with screenshots, shown in the order of their names. */
const SCREENSHOTS = {
  phone: { type: 'phoneScreenshots', name: 'phone', least: 2, most: 8, min: 320, max: 3840 },
  'tablet-7-inch': { type: 'sevenInchScreenshots', name: '7-inch tablet', least: 0, most: 8, min: 320, max: 3840 },
  'tablet-10-inch': { type: 'tenInchScreenshots', name: '10-inch tablet', least: 0, most: 8, min: 1080, max: 7680 },
};
const SCREENSHOT_BYTES = 8 * MB;

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** Null when it is not a PNG. Google also takes JPEG, but Draf keeps to one type. */
export function pngSize(bytes) {
  if (bytes.length < 24 || !bytes.subarray(0, 8).equals(PNG) || bytes.toString('latin1', 12, 16) !== 'IHDR') return null;
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

function singleProblem({ width, height, bytes: most }, bytes) {
  const size = pngSize(bytes);
  if (!size) return 'is not a PNG file';
  if (size.width !== width || size.height !== height) return `is ${size.width} × ${size.height}, but must be ${width} × ${height}`;
  return bytes.length > most ? `is larger than ${most / MB} MB` : null;
}

function screenshotProblem({ min, max }, bytes) {
  const size = pngSize(bytes);
  if (!size) return 'is not a PNG file';
  const { width, height } = size;
  if (width * 16 !== height * 9 && width * 9 !== height * 16) return `is ${width} × ${height}, but must be 9:16 or 16:9`;
  if (Math.min(width, height) < min || Math.max(width, height) > max) {
    return `is ${width} × ${height}, but each side must be ${min} to ${max} pixels`;
  }
  return bytes.length > SCREENSHOT_BYTES ? `is larger than ${SCREENSHOT_BYTES / MB} MB` : null;
}

const list = (folder) => {
  try {
    return readdirSync(folder, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1));
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
};

/** A text without the end of the file, and the same on Windows. */
const clean = (text) => text.replaceAll('\r\n', '\n').trim();

/**
 * The store page, and everything that Google would refuse. For each language: the texts by their field, and `images` with a
 * list for each type of Google Play. Without `isDrawn`, the screenshots may be missing.
 */
export function readStore(folder = FOLDER, isDrawn = true) {
  const problems = [];
  const pages = {};
  const image = (path, problemOf) => {
    const bytes = readFileSync(join(folder, path));
    const problem = problemOf(bytes);
    if (problem) problems.push(`${path} ${problem}.`);
    return { path, bytes, sha256: createHash('sha256').update(bytes).digest('hex') };
  };
  const unknown = (path) => problems.push(`${path} is not a file of the store page. See docker/android-build/README.md.`);

  const top = list(folder);
  for (const { name } of top) if (name !== 'icon.png' && !(name in LANGUAGES)) unknown(name);
  const icon = top.some(({ name }) => name === 'icon.png')
    ? [image('icon.png', (bytes) => singleProblem(SINGLE['icon.png'], bytes))] : [];
  if (icon.length === 0) problems.push('icon.png is missing.');

  for (const language of Object.keys(LANGUAGES)) {
    const files = list(join(folder, language));
    const has = (name) => files.some((file) => file.name === name);
    const page = { images: { icon } };
    for (const { name } of files) {
      if (!(name in TEXTS) && !(name in SCREENSHOTS) && name !== 'feature-graphic.png') unknown(`${language}/${name}`);
    }
    for (const [file, { field, max }] of Object.entries(TEXTS)) {
      const path = `${language}/${file}`;
      page[field] = has(file) ? clean(readFileSync(join(folder, path), 'utf8')) : '';
      if (page[field] === '') problems.push(`${path} is missing or empty.`);
      else if (page[field].length > max) problems.push(`${path} has ${page[field].length} characters, but at most ${max} are allowed.`);
    }
    const graphic = `${language}/feature-graphic.png`;
    page.images.featureGraphic = has('feature-graphic.png')
      ? [image(graphic, (bytes) => singleProblem(SINGLE['feature-graphic.png'], bytes))] : [];
    if (!has('feature-graphic.png')) problems.push(`${graphic} is missing.`);
    for (const [device, rules] of Object.entries(SCREENSHOTS)) {
      const path = `${language}/${device}`;
      const shots = list(join(folder, path)).map(({ name }) => image(`${path}/${name}`, (bytes) => screenshotProblem(rules, bytes)));
      page.images[rules.type] = shots;
      if ((isDrawn && shots.length < rules.least) || shots.length > rules.most) {
        problems.push(`${path} has ${shots.length} screenshots, but must have ${rules.least} to ${rules.most}.`);
      }
    }
    pages[language] = page;
  }
  return { pages, problems };
}

const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

/** Google shows the notes as what is new, so those of the version before are wrong. */
export function oldNotes(cwd = process.cwd()) {
  // Everything but the newest 0 tags: all versions, with the newest first.
  const [newest] = expired(git(cwd, 'tag', '--list', 'v*').split('\n'), 0);
  // A checkout without tags would otherwise pass without comparing anything.
  if (!newest) throw new Error('There are no version tags to compare the release notes with. Fetch them first.');
  const { pages } = readStore(join(cwd, FOLDER), false);
  return Object.keys(LANGUAGES).flatMap((language) => {
    const path = `${FOLDER}/${language}/release-notes.txt`;
    if (git(cwd, 'ls-tree', '--name-only', newest, '--', path) === '') return [];
    return clean(git(cwd, 'show', `${newest}:${path}`)) === pages[language].releaseNotes
      ? [`${language}/release-notes.txt is the same as in ${newest}. Write what is new in this version.`] : [];
  });
}

/** What a file is, in words: "phone, Dutch, `1-record.png`". Null for what is not on the store page itself. */
function describe(path) {
  const [first, second, third] = path.split('/');
  if (path === 'icon.png') return { kind: 'image', name: 'icon' };
  const language = LANGUAGES[first];
  if (!language) return null;
  if (third && second in SCREENSHOTS) return { kind: 'image', name: `${SCREENSHOTS[second].name}, ${language}, \`${third.replaceAll('`', '')}\`` };
  if (second in SINGLE) return { kind: 'image', name: `${SINGLE[second].name}, ${language}` };
  return second in TEXTS && second !== 'release-notes.txt' ? { kind: 'text', name: `${TEXTS[second].name}, ${language}` } : null;
}

/** The files that differ between two folders. */
export function changesBetween(before, after) {
  const files = (folder) => new Map(readdirSync(folder, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name)).map((path) => [path.slice(join(folder, sep).length).replaceAll(sep, '/'), readFileSync(path)]));
  const [old, now] = [files(before), files(after)];
  return [...new Set([...old.keys(), ...now.keys()])].sort().flatMap((path) => {
    const what = describe(path);
    if (!what || (old.has(path) && now.has(path) && old.get(path).equals(now.get(path)))) return [];
    return [{ ...what, word: !old.has(path) ? 'Added' : now.has(path) ? 'Changed' : 'Removed' }];
  });
}

const count = (number, word) => `${number} ${word}${number === 1 ? '' : 's'}`;

/** In the format that the Play Console asks for, so that it can also be pasted there. */
export const taggedNotes = (pages) =>
  Object.entries(pages).map(([language, { releaseNotes }]) => `<${language}>\n${releaseNotes}\n</${language}>`).join('\n');

export const MARK = '<!-- google-play -->';

/** `link` is where the store page can be downloaded. */
export function commentText(changes, pages, link) {
  const total = (kind) => changes.filter((change) => change.kind === kind).length;
  const parts = [total('image') && count(total('image'), 'image'), total('text') && count(total('text'), 'text')].filter(Boolean);
  const lines = changes.map(({ word, name }) => `- ${word}: ${name}`);
  return [
    MARK,
    `**Google Play:** ${parts.length ? `${parts.join(' and ')} of the store page added, changed or removed` : 'no changes to the store page'}`,
    ...(lines.length ? ['', ...lines] : []),
    '', `[Download the store page](${link}) to see all images and texts. After merging to \`main\`, what differs from Google Play is sent there.`,
    '', 'Release notes:', '', '~~~~text', taggedNotes(pages), '~~~~', '',
  ].join('\n');
}

/** Stops with everything that is wrong, and not only the first thing. */
export function mustBeRight(problems) {
  if (problems.length > 0) throw new Error(`The store page is not right:\n${problems.map((problem) => `- ${problem}`).join('\n')}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [command, ...folders] = process.argv.slice(2);
  try {
    if (command === 'check' && folders.length === 1) {
      mustBeRight(readStore(folders[0]).problems);
      console.log('The store page follows the rules of Google Play.');
    } else if (command === 'check-release' && folders.length === 0) {
      mustBeRight([...readStore(FOLDER, false).problems, ...oldNotes()]);
      console.log('The texts follow the rules of Google Play, and the release notes are new.');
    } else if (command === 'comment' && folders.length === 2) {
      process.stdout.write(commentText(changesBetween(...folders), readStore(folders[1]).pages, process.env.STORE_PAGE));
    } else throw new Error('Use: check <folder>, check-release or comment <before> <after>.');
  } catch (error) {
    console.error(`ERROR: ${error.message}`);
    process.exitCode = 1;
  }
}
