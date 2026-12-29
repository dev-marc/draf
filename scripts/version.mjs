// Works out the version of a release from the name of its branch, such as v1.4.0/main, and checks it with the Git tags.
// Before 1.0 versions had two parts: v0.7. See docker/android-build/README.md.
//   node scripts/version.mjs branch <base> <head>  prints the version of a pull request from its branches
//   node scripts/version.mjs merged [commit]       reads pull requests of GitHub from stdin, and prints the version that this
//                                                  commit merged. Without a commit: the version that was merged last
//   node scripts/version.mjs release <version>     refuses a version that this commit cannot release
//   node scripts/version.mjs expired               reads release tags from stdin and prints those to delete
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const KEEP = 5;

function parse(tags) {
  return tags
    .map((tag) => /^v(0|[1-9]\d*)\.(0|[1-9]\d*)(?:\.(0|[1-9]\d*))?$/.exec(tag))
    .filter((match) => match !== null)
    .map(([tag, main, minor, patch = 0]) => ({ tag, main: Number(main), minor: Number(minor), patch: Number(patch) }))
    .sort((a, b) => b.main - a.main || b.minor - a.minor || b.patch - a.patch);
}

/** "1.4.0" for v1.4.0/main, and null for any other branch. */
export const versionOf = (branch) => /^v((?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*))\/main$/.exec(branch ?? '')?.[1] ?? null;

/** Tags of deleted releases stay, so a number is never used twice. */
export function mustBeNew(version, tags) {
  const [newest] = parse(tags);
  if (!newest || parse([newest.tag, `v${version}`])[0].tag !== newest.tag) return version;
  throw new Error(newest.tag === `v${version}` ? `Version ${version} is already released. Make a branch for the next version.`
    : `Version ${newest.tag} is already released, which is newer than ${version}.`);
}

/** Of a pull request to a version branch, or from one to main. Only documentation and the website may go to main without a version. */
export function pullRequestVersion(base, head, tags) {
  const version = base === 'main' ? versionOf(head) : versionOf(base);
  if (version) return mustBeNew(version, tags);
  throw new Error(base === 'main'
    ? `Only a version branch, such as v1.4.0/main, can change more than documentation and the Project Website on main. This is ${head}.`
    : `${base} is not a version branch, such as v1.4.0/main.`);
}

/** The pull request that merged a version with this commit, or the last one that did. Null for documentation or the website. */
export function mergedVersion(pulls, repository, commit) {
  const [pull] = pulls
    // A branch of a fork can have any name.
    .filter(({ merged_at: at, base, head }) => at && base.ref === 'main' && head.repo?.full_name === repository && versionOf(head.ref))
    .filter(({ merge_commit_sha: sha }) => !commit || sha === commit)
    .sort((a, b) => (a.merged_at < b.merged_at ? 1 : -1));
  return pull ? { version: versionOf(pull.head.ref), head: pull.head.sha } : null;
}

/** Everything but the newest releases. Tags that are not a version are left alone. */
export const expired = (tags, keep = KEEP) => parse(tags).slice(keep).map(({ tag }) => tag);

const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).split('\n').filter(Boolean);
const allTags = (cwd) => git(cwd, 'tag', '--list', 'v*');

/** Refuses a commit that is already released or older than a release: running an old build again must not publish it. */
export function mustBeReleasable(version, cwd = process.cwd()) {
  if (!versionOf(`v${version}/main`)) throw new Error(`"${version}" is not a version, such as 1.4.0.`);
  const all = allTags(cwd);
  const included = parse(git(cwd, 'tag', '--list', 'v*', '--merged', 'HEAD')).map(({ tag }) => tag);
  const missing = parse(all).find(({ tag }) => !included.includes(tag));
  if (missing) throw new Error(`This commit does not contain release ${missing.tag}, which is newer.`);
  return mustBeNew(version, all);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [command, ...args] = process.argv.slice(2);
  const input = () => readFileSync(0, 'utf8');
  try {
    if (command === 'branch' && args.length === 2) console.log(pullRequestVersion(...args, allTags(process.cwd())));
    else if (command === 'merged' && args.length <= 1) {
      const pulls = JSON.parse(input());
      // Every change of main comes from a pull request, so without a merged one GitHub has not recorded the merge yet. Never take that
      // for a merge of only documentation: the version would silently not be published.
      if (!pulls.some(({ merged_at: at, merge_commit_sha: sha }) => at && (!args[0] || sha === args[0]))) {
        throw new Error('GitHub knows no merged pull request for this commit.');
      }
      const merged = mergedVersion(pulls, process.env.GITHUB_REPOSITORY, args[0]);
      // For GITHUB_OUTPUT.
      console.log(`version=${merged?.version ?? ''}\nhead=${merged?.head ?? ''}`);
    } else if (command === 'release' && args.length === 1) console.log(mustBeReleasable(args[0]));
    else if (command === 'expired') for (const tag of expired(input().split(/\s+/))) console.log(tag);
    else throw new Error('Use: branch <base> <head>, merged [commit], release <version> or expired.');
  } catch (error) {
    console.error(`ERROR: ${error.message}`);
    process.exitCode = 1;
  }
}
