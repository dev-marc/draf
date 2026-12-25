// Works out version numbers from the Git tags v0.1, v0.2 and so on. See docker/android-build/README.md.
//   node scripts/version.mjs next      prints the version of the next release
//   node scripts/version.mjs expected  the same for a pull request, without checking the commit
//   node scripts/version.mjs expired   reads release tags from stdin and prints those to delete
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/** The main number. Change it to 1 to make the next release 1.0. */
export const MAIN_NUMBER = 0;
export const KEEP = 5;

function parse(tags) {
  return tags
    .map((tag) => /^v(0|[1-9]\d*)\.(0|[1-9]\d*)$/.exec(tag))
    .filter((match) => match !== null)
    .map(([tag, main, minor]) => ({ tag, main: Number(main), minor: Number(minor) }))
    .sort((a, b) => b.main - a.main || b.minor - a.minor);
}

/** Tags of deleted releases stay, so a number is never used twice. */
export function nextVersion(tags, main = MAIN_NUMBER) {
  const [newest] = parse(tags);
  if (newest && newest.main > main) {
    throw new Error(`Version ${newest.tag} exists, so the main number cannot go back to ${main}.`);
  }
  if (newest?.main === main) return `${main}.${newest.minor + 1}`;
  return main === 0 ? '0.1' : `${main}.0`;
}

/** Everything but the newest releases. Tags that are not a version are left alone. */
export const expired = (tags, keep = KEEP) => parse(tags).slice(keep).map(({ tag }) => tag);

const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).split('\n').filter(Boolean);

/** Refuses a commit that is already released or older than a release: running an old build again must not publish it. */
export function nextRelease(cwd = process.cwd(), main = MAIN_NUMBER) {
  const all = git(cwd, 'tag', '--list', 'v*');
  const included = parse(git(cwd, 'tag', '--list', 'v*', '--merged', 'HEAD')).map(({ tag }) => tag);
  const missing = parse(all).find(({ tag }) => !included.includes(tag));
  if (missing) throw new Error(`This commit does not contain release ${missing.tag}, which is newer.`);
  const [here] = parse(git(cwd, 'tag', '--points-at', 'HEAD'));
  if (here) throw new Error(`This commit was already released as ${here.tag}. Run the workflow "Project website" if the website does not show it.`);
  return nextVersion(all, main);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const command = process.argv[2];
  try {
    if (command === 'next') console.log(nextRelease());
    // A pull request may be behind main; its number is only an expectation.
    else if (command === 'expected') console.log(nextVersion(git(process.cwd(), 'tag', '--list', 'v*')));
    else if (command === 'expired') for (const tag of expired(readFileSync(0, 'utf8').split(/\s+/))) console.log(tag);
    else throw new Error('Use: next, expected or expired.');
  } catch (error) {
    console.error(`ERROR: ${error.message}`);
    process.exitCode = 1;
  }
}
