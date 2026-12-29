// Checks the uploads against an imitation of Google's API. Run: node --test scripts/google-play.test.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash, createVerify, generateKeyPairSync } from 'node:crypto';
import { chmodSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { connect, main, PACKAGE, sendRelease, updateStore, uploadToTest } from './google-play.mjs';
import { readStore } from './store.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const { privateKey, publicKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' },
});
const key = JSON.stringify({ client_email: 'draf@example.invalid', private_key: privateKey, token_uri: 'https://evil.example.invalid' });
const NOW = Date.UTC(2026, 11, 28, 12);
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const image = (name) => ({ path: name, bytes: Buffer.from(name), sha256: sha(name) });

const page = (language) => ({
  title: `Title ${language}`, shortDescription: `Short ${language}`, fullDescription: `Full ${language}`, releaseNotes: `New ${language}`,
  images: { icon: [image('icon')], phoneScreenshots: [image(`${language}-1`), image(`${language}-2`)], sevenInchScreenshots: [] },
});
const pages = { 'en-US': page('en-US'), 'nl-NL': page('nl-NL') };
const notes = [{ language: 'en-US', text: 'New en-US' }, { language: 'nl-NL', text: 'New nl-NL' }];

/** Google Play with an app. An edit works on a copy, which takes the place of the real one at the commit. */
function google({ tracks = { alpha: [], production: [] }, bundles = [], listings = {}, refuse = () => null, otherHash = false } = {}) {
  let live = structuredClone({ tracks, bundles, listings });
  let draft = null;
  const calls = [];
  const answer = (status, body) => new Response(body === undefined ? null : JSON.stringify(body), { status });
  const fetch = async (address, { method, headers, body }) => {
    const url = new URL(address);
    if (url.href === 'https://oauth2.googleapis.com/token') {
      const [head, claims, signature] = new URLSearchParams(body).get('assertion').split('.');
      assert.ok(createVerify('RSA-SHA256').update(`${head}.${claims}`).verify(publicKey, signature, 'base64url'));
      const { iss, scope, aud, iat, exp } = JSON.parse(Buffer.from(claims, 'base64url'));
      assert.deepEqual({ iss, scope, aud, iat, exp }, { iss: 'draf@example.invalid', aud: url.href,
        scope: 'https://www.googleapis.com/auth/androidpublisher', iat: NOW / 1000, exp: NOW / 1000 + 3600 });
      return refuse('token') ?? answer(200, { access_token: 'token-1' });
    }
    assert.equal(url.host, 'androidpublisher.googleapis.com');
    assert.equal(headers.Authorization, 'Bearer token-1');
    const isUpload = url.pathname.startsWith('/upload/');
    const path = url.pathname.replace('/upload', '').replace(`/androidpublisher/v3/applications/${PACKAGE}/edits`, '');
    const call = `${method} ${isUpload ? 'upload ' : ''}${path.replace('/7', '') || '/'}${url.search}`;
    calls.push(call);
    const refused = refuse(call);
    if (refused) return refused;
    if (call === 'POST /') {
      draft = structuredClone(live);
      return answer(200, { id: '7' });
    }
    assert.ok(draft, 'an edit is open');
    if (call === 'DELETE /') {
      draft = null;
      return answer(204);
    }
    if (path === '/7:commit') {
      assert.equal(url.search, '?changesInReviewBehavior=ERROR_IF_IN_REVIEW');
      live = draft;
      draft = null;
      return answer(200, { id: '7' });
    }
    const [, , kind, name, type] = path.split('/');
    if (kind === 'tracks' && !name) return answer(200, { tracks: Object.entries(draft.tracks).map(([track, releases]) => ({ track, releases })) });
    if (kind === 'tracks' && method === 'PUT') {
      const { track, releases } = JSON.parse(body);
      assert.equal(track, name);
      draft.tracks[name] = releases;
      return answer(200, {});
    }
    if (kind === 'bundles' && method === 'GET') return answer(200, draft.bundles.length ? { bundles: draft.bundles } : {});
    if (kind === 'bundles' && isUpload) {
      const bundle = { versionCode: Number(body.toString()) };
      draft.bundles.push(bundle);
      return answer(200, bundle);
    }
    if (kind === 'listings' && !name) {
      return answer(200, { listings: Object.entries(draft.listings).map(([language, { images: _, ...texts }]) => ({ language, ...texts })) });
    }
    if (kind === 'listings' && !type) {
      const { language, ...texts } = JSON.parse(body);
      assert.equal(language, name);
      const old = draft.listings[name];
      assert.equal(method, old ? 'PATCH' : 'PUT');
      draft.listings[name] = { images: {}, ...old, ...texts };
      return answer(200, {});
    }
    const images = draft.listings[name].images;
    if (method === 'GET') return answer(200, images[type] ? { images: images[type] } : {});
    if (method === 'DELETE') {
      delete images[type];
      return answer(200, {});
    }
    assert.ok(isUpload && headers['Content-Type'] === 'image/png' && url.search === '?uploadType=media');
    const added = { id: 'x', sha256: otherHash ? 'other' : sha(body) };
    (images[type] ??= []).push(added);
    return answer(200, { image: added });
  };
  return { calls, live: () => live, isOpen: () => draft !== null, google: { fetch, now: () => NOW }, connect: () => connect({ key, fetch, now: () => NOW }) };
}

const error = (status, message, reason) => new Response(JSON.stringify({
  error: { code: status, message, ...(reason && { details: [{ '@type': 'x' }, { reason }] }) },
}), { status });
const release = (build, version, more) => ({ name: version, status: 'completed', versionCodes: [String(build)], ...more });
const bundle = (build) => ({ aab: Buffer.from(String(build)), build, version: `1.3.${build}`, pages });

/** Refuses a call and checks that nothing is published and the edit is gone. */
async function refuses(play, work, pattern) {
  const before = structuredClone(play.live());
  await assert.rejects(async () => work(await play.connect()), pattern);
  assert.deepEqual(play.live(), before);
  assert.equal(play.isOpen(), false);
}

test('uses the package name of the app', () => {
  const config = readFileSync(new URL('../src/app/app.config.ts', import.meta.url), 'utf8');
  assert.equal(/PULL_REQUEST === null \? \{ name: 'Draf', id: '([^']+)' \}/.exec(config)[1], PACKAGE);
});

test('puts a release in the closed test, with its notes in both languages', async () => {
  const play = google({ tracks: { alpha: [release(8, '1.3.8')], production: [release(5, '1.3.5')] } });
  assert.match(await uploadToTest(await play.connect(), bundle(9)), /Draf 1\.3\.9, build 9, is sent to the closed test/);
  assert.deepEqual(play.calls, ['POST /', 'GET /tracks', 'GET /bundles', 'POST upload /bundles?uploadType=media', 'PUT /tracks/alpha',
    'POST :commit?changesInReviewBehavior=ERROR_IF_IN_REVIEW']);
  assert.deepEqual(play.live().tracks, { alpha: [release(9, '1.3.9', { releaseNotes: notes })], production: [release(5, '1.3.5')] });
});

test('the closed test never goes back, and running it again does nothing', async () => {
  const same = google({ tracks: { alpha: [release(9, '1.3.9')] } });
  assert.match(await uploadToTest(await same.connect(), bundle(9)), /already in the closed test/);
  assert.deepEqual(same.calls, ['POST /', 'GET /tracks', 'DELETE /']);
  await refuses(google({ tracks: { alpha: [release(10, '1.3.10')] } }), (edit) => uploadToTest(edit, bundle(9)), /already has build 10/);
});

test('uses a bundle that Google already has', async () => {
  const play = google({ bundles: [{ versionCode: 9 }] });
  await uploadToTest(await play.connect(), bundle(9));
  assert.ok(!play.calls.some((call) => call.includes('upload')));
  assert.deepEqual(play.live().tracks.alpha[0].versionCodes, ['9']);
});

test('refuses a bundle with another build number, and an unknown track', async () => {
  await refuses(google(), (edit) => uploadToTest(edit, { ...bundle(9), aab: Buffer.from('12') }), /Google read build 12 from the app bundle, not 9/);
  await refuses(google({ tracks: { runners: [], production: [] } }), (edit) => uploadToTest(edit, bundle(9)),
    /no track "alpha"\. It has: runners, production/);
});

test('publishes nothing when any step fails', async () => {
  const listings = { 'en-US': { title: 'Old', images: { phoneScreenshots: [image('old')] } } };
  const setup = { listings, tracks: { alpha: [release(8, '1.3.8')], production: [] } };
  const works = [(edit) => uploadToTest(edit, bundle(9)), (edit) => updateStore(edit, { pages })];
  for (const work of works) {
    const good = google(setup);
    await work(await good.connect());
    // Each request in turn, except opening the edit: then there is nothing to drop.
    for (let n = 1; n < good.calls.length; n++) {
      let i = 0;
      await refuses(google({ ...setup, refuse: (call) => (call !== 'token' && i++ === n ? error(500, 'Broken') : null) }), work, /500\): Broken/);
    }
  }
});

test('leaves a running review alone, and says what to do', async () => {
  const refuse = (call) => (call.includes(':commit') ? error(400, 'In review', 'CHANGES_ALREADY_IN_REVIEW') : null);
  const setup = { refuse, tracks: { alpha: [release(8, '1.3.8')], production: [] } };
  const pattern = /still reviewing an earlier change, so nothing was changed\. Run this job again/;
  const message = ({ message: text }) => pattern.test(text);
  await refuses(google(setup), (edit) => uploadToTest(edit, bundle(9)), message);
  await refuses(google(setup), (edit) => updateStore(edit, { pages }), message);
  await refuses(google(setup), (edit) => sendRelease(edit, { ...bundle(9), problems: [] }), message);
});

test('sends only what differs to the store page, and keeps the order and the rest', async () => {
  const { images, releaseNotes: _, ...texts } = page('en-US');
  const listings = {
    'en-US': { ...texts, fullDescription: 'Full en-US\r\n', shortDescription: 'Old', video: 'https://video.example', images: { ...images, phoneScreenshots: [...images.phoneScreenshots].reverse() } },
    'de-DE': { title: 'Titel', images: {} },
  };
  const play = google({ listings });
  assert.deepEqual((await updateStore(await play.connect(), { pages })).split('\n').slice(1), ['- English: short description', '- English: phoneScreenshots',
    '- Dutch: title', '- Dutch: short description', '- Dutch: full description', '- Dutch: icon', '- Dutch: phoneScreenshots']);
  assert.deepEqual(play.calls.filter((call) => /en-US/.test(call) && !call.startsWith('GET')), ['PATCH /listings/en-US', 'DELETE /listings/en-US/phoneScreenshots',
    'POST upload /listings/en-US/phoneScreenshots?uploadType=media', 'POST upload /listings/en-US/phoneScreenshots?uploadType=media']);
  const { listings: after } = play.live();
  for (const [language, { images: expected, ...rest }] of Object.entries(pages)) {
    assert.equal(after[language].shortDescription, rest.shortDescription);
    assert.equal(after[language].releaseNotes, undefined);
    assert.deepEqual(after[language].images.phoneScreenshots.map(({ sha256 }) => sha256), expected.phoneScreenshots.map(({ sha256 }) => sha256));
  }
  assert.equal(after['en-US'].video, 'https://video.example');
  assert.deepEqual(after['de-DE'], listings['de-DE']);

  play.calls.length = 0;
  assert.match(await updateStore(await play.connect(), { pages }), /already up to date/);
  assert.ok(!play.calls.some((call) => call.includes(':commit')));
});

test('sends a new store page in one edit, with everything before the commit', async () => {
  const play = google();
  await updateStore(await play.connect(), { pages });
  const drop = (language, type) => `DELETE /listings/${language}/${type}`;
  const upload = (language, type) => `POST upload /listings/${language}/${type}?uploadType=media`;
  const all = (language) => [`PUT /listings/${language}`, drop(language, 'icon'), upload(language, 'icon'),
    drop(language, 'phoneScreenshots'), upload(language, 'phoneScreenshots'), upload(language, 'phoneScreenshots')];
  assert.deepEqual(play.calls, ['POST /', 'GET /listings', ...all('en-US'), ...all('nl-NL'), 'POST :commit?changesInReviewBehavior=ERROR_IF_IN_REVIEW']);
});

test('removes images at Google that are no longer on the store page', async () => {
  const listings = Object.fromEntries(Object.entries(pages).map(([language, { releaseNotes: __, images, ...texts }]) =>
    [language, { ...texts, images: { ...images, sevenInchScreenshots: language === 'en-US' ? [image('tablet')] : [] } }]));
  const play = google({ listings });
  assert.match(await updateStore(await play.connect(), { pages }), /\n- English: sevenInchScreenshots$/);
  assert.equal(play.live().listings['en-US'].images.sevenInchScreenshots, undefined);
  assert.equal(play.live().listings['en-US'].images.phoneScreenshots.length, 2);
});

test('sends the app and the store page in one change, because Google reviews one at a time', async () => {
  const play = google({ tracks: { alpha: [release(8, '1.3.8')], production: [release(5, '1.3.5')] } });
  const { text, storeError } = await sendRelease(await play.connect(), { ...bundle(9), problems: [] });
  assert.equal(storeError, undefined);
  assert.match(text, /build 9, is sent to the closed test[^]*sent to the store page[^]*- Dutch: phoneScreenshots/);
  assert.equal(play.calls.filter((call) => call.includes(':commit')).length, 1);
  assert.deepEqual(play.live().tracks, { alpha: [release(9, '1.3.9', { releaseNotes: notes })], production: [release(5, '1.3.5')] });
  assert.equal(play.live().listings['nl-NL'].title, 'Title nl-NL');

  play.calls.length = 0;
  assert.match((await sendRelease(await play.connect(), { ...bundle(9), problems: [] })).text, /already in the closed test[^]*already up to date/);
  assert.ok(!play.calls.some((call) => call.includes(':commit') || call.startsWith('PUT')), 'running it again changes nothing');
});

test('the testers get the app when the store page fails', async () => {
  const setup = { tracks: { alpha: [release(8, '1.3.8')] } };
  const cases = [
    [google({ ...setup, refuse: (call) => (call.includes('phoneScreenshots') ? error(400, 'Bad image') : null) }), [], /Bad image/],
    [google(setup), ['en-US/phone has 0 screenshots.'], /has 0 screenshots/],
  ];
  for (const [play, problems, pattern] of cases) {
    const { text, storeError } = await sendRelease(await play.connect(), { ...bundle(9), problems });
    assert.match(text, /build 9, is sent to the closed test/);
    assert.match(storeError, pattern);
    assert.deepEqual([play.live().tracks.alpha[0].name, play.live().listings], ['1.3.9', {}]);
  }
  await refuses(google({ ...setup, refuse: (call) => (call.includes('/bundles') ? error(400, 'Bad bundle') : null) }),
    (edit) => sendRelease(edit, { ...bundle(9), problems: [] }), /Bad bundle/);
});

/** The real store page, with the start of a PNG in place of the screenshots, which are not in the repository. */
function storeFolder(folder) {
  const store = join(folder, 'store');
  cpSync(join(root, 'src/store'), store, { recursive: true });
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]), Buffer.from('IHDR'), Buffer.from([0, 0, 4, 56, 0, 0, 7, 128])]);
  for (const language of ['en-US', 'nl-NL']) {
    mkdirSync(join(store, language, 'phone'));
    for (const name of ['1', '2']) writeFileSync(join(store, language, 'phone', `${name}.png`), png);
  }
  return store;
}

/** Runs the command as the workflows do, but with the imitation. Returns what it wrote for GitHub. */
async function command(t, play, name, change = () => {}) {
  const folder = mkdtempSync(join(tmpdir(), 'draf-play-'));
  const log = t.mock.method(console, 'log', () => {});
  try {
    const [output, summary, aab] = ['output', 'summary', 'draf.aab'].map((file) => join(folder, file));
    writeFileSync(output, '');
    writeFileSync(summary, '');
    writeFileSync(aab, '9');
    const store = storeFolder(folder);
    change(store);
    await main(name === 'release' ? [name, aab, '9', '1.3.9', store] : [name, store],
      { GOOGLE_PLAY_KEY: key, GITHUB_OUTPUT: output, GITHUB_STEP_SUMMARY: summary }, play.google);
    const written = { output: readFileSync(output, 'utf8'), summary: readFileSync(summary, 'utf8') };
    const all = JSON.stringify([written, log.mock.calls.map((call) => call.arguments)]);
    for (const secret of ['token-1', 'PRIVATE KEY']) assert.ok(!all.includes(secret));
    return written;
  } finally {
    log.mock.restore();
    rmSync(folder, { recursive: true, force: true });
  }
}

test('the commands send the real store page and release to Google', async (t) => {
  const { pages: real } = readStore(join(root, 'src/store'), false);
  const play = google();
  assert.equal((await command(t, play, 'release')).output, 'version=1.3.9\nstore=sent\n');
  assert.equal((await command(t, play, 'release')).output, 'version=1.3.9\nstore=sent\n', 'also when it is already there');
  assert.deepEqual(play.live().tracks.alpha, [release(9, '1.3.9', { releaseNotes: Object.entries(real).map(([language, { releaseNotes: text }]) => ({ language, text })) })]);
  for (const [language, { title }] of Object.entries(real)) {
    assert.equal(play.live().listings[language].title, title);
    assert.equal(play.live().listings[language].images.phoneScreenshots.length, 2);
  }
  assert.match((await command(t, play, 'store')).summary, /already up to date/);
});

test('a store page that breaks a rule is not sent, and the next job says so', async (t) => {
  const tooLong = (store) => writeFileSync(join(store, 'nl-NL/title.txt'), 'x'.repeat(31));
  const play = google();
  const { output, summary } = await command(t, play, 'release', tooLong);
  assert.equal(output, 'version=1.3.9\nstore=failed\n');
  assert.match(summary, /The store page was not sent\. The next job tries it again\.[^]*title\.txt has 31 characters/);
  assert.deepEqual(play.live().listings, {});
  await assert.rejects(command(t, play, 'store', tooLong), /title\.txt has 31 characters/);
});

test('tells when Google gives images another fingerprint', async () => {
  assert.match(await updateStore(await google({ otherHash: true }).connect(), { pages }), /another fingerprint/);
  assert.doesNotMatch(await updateStore(await google().connect(), { pages }), /another fingerprint/);
});

test('only a completed release counts as already there', async () => {
  const older = release(8, '1.3.8');
  const works = { alpha: (edit) => uploadToTest(edit, bundle(9)) };
  for (const [track, work] of Object.entries(works)) {
    const setup = (status) => google({ bundles: [{ versionCode: 9 }],
      tracks: { alpha: [release(9, '1.3.9')], production: [], [track]: [older, release(9, '1.3.9', { status })] } });
    const draft = setup('draft');
    assert.match(await work(await draft.connect()), /is sent to/);
    assert.deepEqual(draft.live().tracks[track].map(({ status, versionCodes }) => [status, versionCodes]), [['completed', ['9']]]);
    for (const status of ['halted', 'inProgress']) await refuses(setup(status), work, new RegExp(`has build 9 with the status ${status}\\. Finish`));
  }
});

test('never shows the key, and keeps an error of Google on one line', async () => {
  const wrong = ['{"private_key": "SECRET', '{}', JSON.stringify({ client_email: 'a', private_key: 'SECRET' })];
  for (const text of wrong) {
    await assert.rejects(connect({ key: text, fetch: () => assert.fail('no request') }), ({ message }) => /GOOGLE_PLAY_KEY/.test(message) && !message.includes('SECRET'));
  }
  const answers = [[() => new Response('{"error":"invalid_grant"}', { status: 400 }), /^Google refused the key \(400\): invalid_grant$/],
    [() => new Response('<html>', { status: 502 }), /^Google refused the key \(502\)$/],
    [() => error(403, 'One\n::error::two'), /^Google refused the key \(403\): One ::error::two$/]];
  for (const [refuse, pattern] of answers) {
    await assert.rejects(google({ refuse }).connect(), ({ message }) => pattern.test(message));
  }
});

test('without a key it fails, and no command reaches production', () => {
  const script = fileURLToPath(new URL('google-play.mjs', import.meta.url));
  const run = (...args) => spawnSync(process.execPath, [script, ...args],
    { encoding: 'utf8', cwd: root, env: { PATH: process.env.PATH, GOOGLE_PLAY_KEY: '' } });
  for (const args of [['release', 'draf.aab', '9', '1.3.9', 'src/store'], ['store', 'src/store']]) {
    const { status, stderr } = run(...args);
    assert.equal(status, 1);
    assert.match(stderr, /GOOGLE_PLAY_KEY is not set/);
  }
  for (const args of [[], ['production', '1.3.9'], ['release'], ['release', 'draf.aab', 'x', '1.3.9', 'src/store'], ['store']]) assert.match(run(...args).stderr, /ERROR: Use:/);
  assert.doesNotMatch(readFileSync(script, 'utf8'), /tracks\/production|track: 'production'/);
});
