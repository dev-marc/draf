// Uploads Draf to Google Play. See .docs/adr/adr-015-github-uploads-to-google-play.md, adr-016-one-branch-per-version.md and docker/android-build/README.md.
//   node scripts/google-play.mjs release <aab> <build> <version> <store page>  puts a release in the closed test, with what
//                                                                              changed on the store page
//   node scripts/google-play.mjs store <store page>                            only sends what changed on the store page
// The store page is the folder that scripts/store-images.mjs makes. Only the owner moves a version to production, in the Play Console.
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

async function trackOf({ call }, name) {
  const { tracks = [] } = await call('the list of tracks', 'GET', '/tracks');
  const track = tracks.find((one) => one.track === name);
  if (!track) {
    throw new Error(`Google Play has no track "${name}". It has: ${oneLine(tracks.map((one) => one.track).join(', ')) || 'none'}. `
      + 'For another closed test, change TEST_TRACK in scripts/google-play.mjs.');
  }
  return track;
}

const notesOf = (pages) => Object.entries(pages).map(([language, { releaseNotes }]) => ({ language, text: releaseNotes }));

/** Puts the bundle in the closed test, and tells whether anything changed. */
async function putInTest(change, { aab, build, version, pages }) {
  if (isThere(await trackOf(change, TEST_TRACK), build, 'The closed test')) return false;
  const { bundles = [] } = await change.call('the list of bundles', 'GET', '/bundles');
  // Uploaded by hand before, for example to the internal test. Google refuses the same number twice.
  if (!bundles.some(({ versionCode }) => versionCode === build)) {
    const { versionCode } = await change.upload('the app bundle', '/bundles', aab, 'application/octet-stream');
    if (versionCode !== build) throw new Error(`Google read build ${versionCode} from the app bundle, not ${build}.`);
  }
  await change.call('the release in the closed test', 'PUT', `/tracks/${TEST_TRACK}`, {
    json: { track: TEST_TRACK, releases: [{ name: version, status: 'completed', versionCodes: [String(build)], releaseNotes: notesOf(pages) }] },
  });
  return true;
}

const testText = (isNew, { build, version }) => (isNew
  ? `Draf ${version}, build ${build}, is sent to the closed test. Google may review it first.` : `Build ${build} is already in the closed test.`);

/** Running it again after it worked changes nothing. */
export const uploadToTest = (edit, app) => edit(async (change) => {
  const isNew = await putInTest(change, app);
  if (isNew) await change.commit();
  return testText(isNew, app);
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

/** Puts what differs on the store page. Returns nothing if it is up to date, or else what was changed. */
async function putStore(change, pages) {
  const differences = await compare(change, pages);
  const lines = linesOf(differences);
  if (lines.length === 0) return null;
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
  return `These are sent to the store page. Google may review them first.\n${lines.map((line) => `- ${line}`).join('\n')}${isOther
    ? '\n\nGoogle gives an image another fingerprint than the file has, so the next check will see all images as changed.' : ''}`;
}

const UP_TO_DATE = 'The store page is already up to date.';

export const updateStore = (edit, { pages }) => edit(async (change) => {
  const text = await putStore(change, pages);
  if (text) await change.commit();
  return text ?? UP_TO_DATE;
});

/**
 * The app and the store page go in one change, because Google refuses a second one while it reviews the first. If the store page
 * fails, the testers still get the app. `storeError` then tells why.
 */
export async function sendRelease(edit, { problems, ...app }) {
  let storeError;
  try {
    mustBeRight(problems);
    return { text: await edit(async (change) => {
      const isNew = await putInTest(change, app);
      const store = await putStore(change, app.pages);
      if (isNew || store) await change.commit();
      return `${testText(isNew, app)}\n\n${store ?? UP_TO_DATE}`;
    }) };
  } catch (error) {
    storeError = error.message;
  }
  return { text: await uploadToTest(edit, app), storeError };
}

/** In the log, and on the page of the workflow. */
function reportTo(summary, text) {
  console.log(text);
  if (summary) appendFileSync(summary, `${text}\n`);
}

/** Tests give their own environment and `google`, with a `fetch` that does not reach Google. */
export async function main([command, ...args], env = process.env, google = {}) {
  const { GOOGLE_PLAY_KEY: key, GITHUB_OUTPUT: output } = env;
  const report = (text) => reportTo(env.GITHUB_STEP_SUMMARY, text);
  const isRight = { release: args.length === 4 && /^[1-9]\d*$/.test(args[1]) && /^\d+\.\d+\.\d+$/.test(args[2]), store: args.length === 1 };
  if (!isRight[command]) throw new Error('Use: release <aab> <build> <version> <store page>, or store <store page>.');
  if (!key) throw new Error('GOOGLE_PLAY_KEY is not set, so nothing goes to Google Play. See docker/android-build/README.md.');
  const { pages, problems } = readStore(args.at(-1));
  const edit = await connect({ key, ...google });
  if (command === 'store') {
    mustBeRight(problems);
    report(await updateStore(edit, { pages }));
    return;
  }
  const [aab, build, version] = args;
  const { text, storeError } = await sendRelease(edit, { aab: readFileSync(aab), build: Number(build), version, pages, problems });
  report(text);
  if (storeError) report(`The store page was not sent. The next job tries it again. ${storeError}`);
  // The version makes the deployment at GitHub link to the release. Only written after Google accepted it.
  if (output) appendFileSync(output, `version=${version}\nstore=${storeError ? 'failed' : 'sent'}\n`);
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
