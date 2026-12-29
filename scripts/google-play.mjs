// Uploads Draf to Google Play. See .docs/adr/adr-015-github-uploads-to-google-play.md and docker/android-build/README.md.
//   node scripts/google-play.mjs test <aab> <build> <version>  puts a release in the closed test
//   node scripts/google-play.mjs store-changes                 tells whether the store page at Google differs from src/store/
//   node scripts/google-play.mjs store                         puts src/store/ on the store page
//   node scripts/google-play.mjs production <version>          moves that version from the closed test to production
//
// The key of the service account is in GOOGLE_PLAY_KEY. Never print it, the access token, or a whole answer of Google.
import { createSign } from 'node:crypto';
import { appendFileSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { LANGUAGES, mustBeRight, readStore } from './store.mjs';

export const PACKAGE = 'run.draf.app';
/** What the API calls the standard closed test. */
export const TEST_TRACK = 'alpha';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const HOST = 'https://androidpublisher.googleapis.com';
const APP = `/androidpublisher/v3/applications/${PACKAGE}`;
const TIMEOUT_MS = 5 * 60_000;

/** One line, so that it cannot be a command for GitHub, and short. */
const oneLine = (text) => String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, 500);

export class PlayError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function errorOf(response, what) {
  let error;
  try {
    ({ error } = await response.json());
  } catch {
    // Not from the API itself.
  }
  const reasons = [...(error?.details ?? []), ...(error?.errors ?? [])].map(({ reason }) => reason).filter(Boolean);
  if (reasons.includes('CHANGES_ALREADY_IN_REVIEW')) {
    return new PlayError(response.status, 'Google is still reviewing an earlier change, so nothing was changed. '
      + 'Run this job again after the review.');
  }
  // At the address for the token, the error is a word and not an object.
  const text = oneLine(typeof error === 'string' ? error : error?.message);
  return new PlayError(response.status, `Google refused ${what} (${response.status})${text && `: ${text}`}`);
}

const base64Url = (value) => Buffer.from(value).toString('base64url');

async function accessToken(key, fetch, now) {
  let account;
  try {
    account = JSON.parse(key);
  } catch {
    // The message of JSON.parse can contain a part of the key.
  }
  if (typeof account?.client_email !== 'string' || typeof account.private_key !== 'string') {
    throw new Error('GOOGLE_PLAY_KEY is not the JSON key of a service account.');
  }
  const seconds = Math.floor(now() / 1000);
  const claims = `${base64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))}.${base64Url(JSON.stringify({
    iss: account.client_email, scope: 'https://www.googleapis.com/auth/androidpublisher', aud: TOKEN_URL, iat: seconds, exp: seconds + 3600,
  }))}`;
  let signature;
  try {
    signature = createSign('RSA-SHA256').update(claims).sign(account.private_key, 'base64url');
  } catch {
    throw new Error('The private key in GOOGLE_PLAY_KEY cannot be used.');
  }
  const response = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${claims}.${signature}` }).toString(),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw await errorOf(response, 'the key');
  return (await response.json()).access_token;
}

/** `edit` collects changes at Google. Nothing is visible until `commit`, and without it Google forgets them. */
export async function connect({ key, fetch = globalThis.fetch, now = Date.now }) {
  const token = await accessToken(key, fetch, now);
  const call = async (what, method, path, { json, bytes, type } = {}) => {
    const response = await fetch(`${HOST}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(json !== undefined && { 'Content-Type': 'application/json' }),
        ...(bytes !== undefined && { 'Content-Type': type }),
      },
      body: json === undefined ? bytes : JSON.stringify(json),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) throw await errorOf(response, what);
    const text = await response.text();
    return text === '' ? {} : JSON.parse(text);
  };

  return async function edit(work) {
    const { id } = await call('to start a change', 'POST', `${APP}/edits`, { json: {} });
    const path = `${APP}/edits/${id}`;
    let isCommitted = false;
    try {
      return await work({
        call: (what, method, rest, options) => call(what, method, `${path}${rest}`, options),
        upload: (what, rest, bytes, type) => call(what, 'POST', `/upload${path}${rest}?uploadType=media`, { bytes, type }),
        async commit() {
          // Without this, Google cancels a review that is still running.
          await call('the change', 'POST', `${path}:commit?changesInReviewBehavior=ERROR_IF_IN_REVIEW`);
          isCommitted = true;
        },
      });
    } finally {
      // Only tidying up: Google also deletes it after a while.
      if (!isCommitted) await call('to drop the change', 'DELETE', path).catch(() => {});
    }
  };
}

const buildOf = ({ versionCodes = [] }) => Math.max(0, ...versionCodes.map(Number));

/** Whether everyone in this track already gets the build. A draft is not there yet, and what the owner stopped stays stopped. */
function isThere({ releases = [] }, build, where) {
  const newest = Math.max(0, ...releases.map(buildOf));
  if (newest > build) {
    const { status } = releases.find((release) => buildOf(release) === newest);
    throw new Error(`${where} already has build ${newest} (${oneLine(status)}), which is newer than ${build}.`);
  }
  const statuses = releases.filter((release) => buildOf(release) === build).map(({ status }) => status);
  if (statuses.includes('completed')) return true;
  const other = statuses.find((status) => status !== 'draft');
  if (other) throw new Error(`${where} has build ${build} with the status ${oneLine(other)}. Finish that release in the Play Console.`);
  return false;
}

const NO_ACCESS = 'Google may not have given production access yet: see the Dashboard in the Play Console.';

async function trackOf({ call }, name) {
  const { tracks = [] } = await call('the list of tracks', 'GET', '/tracks');
  const track = tracks.find((one) => one.track === name);
  if (!track) {
    throw new Error(`Google Play has no track "${name}". It has: ${oneLine(tracks.map((one) => one.track).join(', ')) || 'none'}. `
      + (name === TEST_TRACK ? 'For another closed test, change TEST_TRACK in scripts/google-play.mjs.' : NO_ACCESS));
  }
  return track;
}

const notesOf = (pages) => Object.entries(pages).map(([language, { releaseNotes }]) => ({ language, text: releaseNotes }));

/** Puts the bundle of a GitHub release in the closed test. Running it again after it worked changes nothing. */
export const uploadToTest = (edit, { aab, build, version, pages }) =>
  edit(async (change) => {
    if (isThere(await trackOf(change, TEST_TRACK), build, 'The closed test')) return `Build ${build} is already in the closed test.`;
    const { bundles = [] } = await change.call('the list of bundles', 'GET', '/bundles');
    // Uploaded by hand before, for example to the internal test. Google refuses the same number twice.
    if (!bundles.some(({ versionCode }) => versionCode === build)) {
      const { versionCode } = await change.upload('the app bundle', '/bundles', aab, 'application/octet-stream');
      if (versionCode !== build) throw new Error(`Google read build ${versionCode} from the app bundle, not ${build}.`);
    }
    await change.call('the release in the closed test', 'PUT', `/tracks/${TEST_TRACK}`, {
      json: { track: TEST_TRACK, releases: [{ name: version, status: 'completed', versionCodes: [String(build)], releaseNotes: notesOf(pages) }] },
    });
    await change.commit();
    return `Draf ${version}, build ${build}, is sent to the closed test. Google may review it first.`;
  });

const FIELDS = { title: 'title', shortDescription: 'short description', fullDescription: 'full description' };
const sameText = (a = '', b = '') => a.replaceAll('\r\n', '\n').trim() === b;

/** What differs between Google Play and src/store/, for each language. Other languages at Google stay as they are. */
async function compare({ call }, pages) {
  const { listings = [] } = await call('the store page', 'GET', '/listings');
  const result = [];
  for (const [language, page] of Object.entries(pages)) {
    const listing = listings.find((one) => one.language === language);
    const fields = Object.keys(FIELDS).filter((field) => !listing || !sameText(listing[field], page[field]));
    const types = [];
    for (const [type, images] of Object.entries(page.images)) {
      const { images: current = [] } = listing ? await call('the images', 'GET', `/listings/${language}/${type}`) : {};
      if (current.map(({ sha256 }) => sha256).join() !== images.map(({ sha256 }) => sha256).join()) types.push(type);
    }
    result.push({ language, isNew: !listing, fields, types });
  }
  return result;
}

const linesOf = (differences) => differences.flatMap(({ language, fields, types }) =>
  [...fields.map((field) => FIELDS[field]), ...types].map((what) => `${LANGUAGES[language]}: ${what}`));

export const storeChanges = (edit, { pages }) => edit(async (change) => linesOf(await compare(change, pages)));

export const updateStore = (edit, { pages }) =>
  edit(async (change) => {
    const differences = await compare(change, pages);
    const lines = linesOf(differences);
    if (lines.length === 0) return 'The store page is already up to date.';
    let isOther = false;
    for (const { language, isNew, fields, types } of differences) {
      const page = pages[language];
      if (fields.length > 0) {
        // PATCH leaves the video alone, which is not in src/store/.
        await change.call(`the texts in ${LANGUAGES[language]}`, isNew ? 'PUT' : 'PATCH', `/listings/${language}`, {
          json: { language, ...Object.fromEntries(fields.map((field) => [field, page[field]])) },
        });
      }
      for (const type of types) {
        await change.call('to replace the images', 'DELETE', `/listings/${language}/${type}`);
        // One at a time: Google shows them in the order in which they arrive.
        for (const { path, bytes, sha256 } of page.images[type]) {
          const { image } = await change.upload(path, `/listings/${language}/${type}`, bytes, 'image/png');
          if (image?.sha256 !== sha256) isOther = true;
        }
      }
    }
    await change.commit();
    return `These are sent to the store page. Google may review them first.\n${lines.map((line) => `- ${line}`).join('\n')}${isOther
      ? '\n\nGoogle gives an image another fingerprint than the file has, so the next check will see all images as changed.' : ''}`;
  });

/** By this script a release is called "1.3.7", and by the Play Console "50 (1.3.7)". */
const isVersion = ({ name, versionCodes = [] }, version) =>
  name === version || versionCodes.some((code) => name === `${code} (${version})`);

export const moveToProduction = (edit, { version }) =>
  edit(async (change) => {
    const { releases = [] } = await trackOf(change, TEST_TRACK);
    const release = releases.find((one) => one.status === 'completed' && isVersion(one, version));
    if (!release) {
      const names = oneLine(releases.map(({ name, status }) => `${name} (${status})`).join(', '));
      throw new Error(`Draf ${version} is not in the closed test. It has: ${names || 'nothing'}.`);
    }
    try {
      const build = buildOf(release);
      if (isThere(await trackOf(change, 'production'), build, 'Production')) return `Draf ${version} is already in production.`;
      const { name, versionCodes, releaseNotes } = release;
      await change.call('the release in production', 'PUT', '/tracks/production', {
        json: { track: 'production', releases: [{ name, status: 'completed', versionCodes, releaseNotes }] },
      });
      await change.commit();
      return `Draf ${version}, build ${build}, is sent to production. Google may review it first.`;
    } catch (error) {
      if (error instanceof PlayError && [400, 403].includes(error.status) && !/review/i.test(error.message)) {
        error.message = `${error.message.replace(/\.$/, '')}. ${NO_ACCESS}`;
      }
      throw error;
    }
  });

/** In the log, and on the page of the workflow. */
function reportTo(summary, text) {
  console.log(text);
  if (summary) appendFileSync(summary, `${text}\n`);
}

/** Tests give their own environment and `google`, with a `fetch` that does not reach Google. */
export async function main([command, ...args], env = process.env, google = {}) {
  const { GOOGLE_PLAY_KEY: key, GITHUB_OUTPUT: output } = env;
  const report = (text) => reportTo(env.GITHUB_STEP_SUMMARY, text);
  const [first, build, version] = args;
  /** For the badge in the README. Only written after Google accepted it. */
  const sent = (name) => output && appendFileSync(output, `version=${name}\n`);
  const isRight = { test: args.length === 3 && /^[1-9]\d*$/.test(build), 'store-changes': true, store: true, production: /^\d+\.\d+\.\d+$/.test(first) };
  if (!isRight[command]) throw new Error('Use: test <aab> <build> <version>, store-changes, store or production <version>, such as 1.3.7.');
  if (!key) {
    const text = 'GOOGLE_PLAY_KEY is not set, so nothing goes to Google Play. See docker/android-build/README.md.';
    // What the owner started by hand must not look as if it worked.
    if (command === 'store' || command === 'production') throw new Error(text);
    console.log(`::notice::${text}`);
    return;
  }
  const { pages, problems } = readStore();
  if (command !== 'production') mustBeRight(problems);
  const edit = await connect({ key, ...google });
  if (command === 'test') {
    report(await uploadToTest(edit, { aab: readFileSync(first), build: Number(build), version, pages }));
    sent(version);
  } else if (command === 'store') report(await updateStore(edit, { pages }));
  else if (command === 'production') {
    report(await moveToProduction(edit, { version: first }));
    sent(first);
  } else {
    const lines = await storeChanges(edit, { pages });
    report(lines.length ? `The store page changes after your approval:\n${lines.map((line) => `- ${line}`).join('\n')}`
      : 'The store page at Google is up to date.');
    if (output) appendFileSync(output, `changed=${lines.length > 0}\n`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await main(process.argv.slice(2));
  } catch (error) {
    // Only messages of this script and Google's own explanation, never a stack or the key.
    console.error(`ERROR: ${error.message}`);
    process.exitCode = 1;
  }
}
