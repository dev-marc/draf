// Checks the uploads against an imitation of Google's API. Run: node --test scripts/google-play.test.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash, createVerify, generateKeyPairSync } from 'node:crypto';
import { chmodSync, cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { connect, main, moveToProduction, PACKAGE, storeChanges, updateStore, uploadToTest } from './google-play.mjs';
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
  assert.equal(/^\s*package: '([^']+)'/m.exec(config)[1], PACKAGE);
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
  const works = [(edit) => uploadToTest(edit, bundle(9)), (edit) => updateStore(edit, { pages }), (edit) => moveToProduction(edit, { version: '1.3.8' })];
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
  const pattern = /^(?!.*production access).*still reviewing an earlier change, so nothing was changed\. Run this job again/;
  const message = ({ message: text }) => pattern.test(text);
  await refuses(google(setup), (edit) => uploadToTest(edit, bundle(9)), message);
  await refuses(google(setup), (edit) => updateStore(edit, { pages }), message);
  await refuses(google(setup), (edit) => moveToProduction(edit, { version: '1.3.8' }), message);
});

test('sends only what differs to the store page, and keeps the order and the rest', async () => {
  const { images, releaseNotes: _, ...texts } = page('en-US');
  const listings = {
    'en-US': { ...texts, fullDescription: 'Full en-US\r\n', shortDescription: 'Old', video: 'https://video.example', images: { ...images, phoneScreenshots: [...images.phoneScreenshots].reverse() } },
    'de-DE': { title: 'Titel', images: {} },
  };
  const play = google({ listings });
  assert.deepEqual(await storeChanges(await play.connect(), { pages }), ['English: short description', 'English: phoneScreenshots',
    'Dutch: title', 'Dutch: short description', 'Dutch: full description', 'Dutch: icon', 'Dutch: phoneScreenshots']);
  assert.ok(play.calls.every((call) => call.startsWith('GET') || call === 'POST /' || call === 'DELETE /'), 'looking changes nothing');
  assert.equal(play.isOpen(), false);

  play.calls.length = 0;
  assert.match(await updateStore(await play.connect(), { pages }), /- English: short description\n- English: phoneScreenshots\n- Dutch: title/);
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
  assert.deepEqual(await storeChanges(await play.connect(), { pages }), []);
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
  assert.deepEqual(await storeChanges(await play.connect(), { pages }), ['English: sevenInchScreenshots']);
  await updateStore(await play.connect(), { pages });
  assert.equal(play.live().listings['en-US'].images.sevenInchScreenshots, undefined);
  assert.equal(play.live().listings['en-US'].images.phoneScreenshots.length, 2);
});

/** Runs the command as the workflows do, but with the imitation. Returns what it wrote for GitHub. */
async function command(t, play, ...args) {
  const folder = mkdtempSync(join(tmpdir(), 'draf-play-'));
  const log = t.mock.method(console, 'log', () => {});
  const before = process.cwd();
  try {
    const [output, summary, aab] = ['output', 'summary', 'draf.aab'].map((name) => join(folder, name));
    writeFileSync(output, '');
    writeFileSync(summary, '');
    writeFileSync(aab, '9');
    process.chdir(root);
    await main(args.map((arg) => (arg === 'AAB' ? aab : arg)), { GOOGLE_PLAY_KEY: key, GITHUB_OUTPUT: output, GITHUB_STEP_SUMMARY: summary }, play.google);
    const written = { output: readFileSync(output, 'utf8'), summary: readFileSync(summary, 'utf8') };
    const all = JSON.stringify([written, log.mock.calls.map((call) => call.arguments)]);
    for (const secret of ['token-1', 'PRIVATE KEY']) assert.ok(!all.includes(secret));
    return written;
  } finally {
    process.chdir(before);
    log.mock.restore();
    rmSync(folder, { recursive: true, force: true });
  }
}

test('the commands send the real store page and release to Google', async (t) => {
  const { pages: real } = readStore(join(root, 'src/store'));
  const play = google();
  await command(t, play, 'test', 'AAB', '9', '1.3.9');
  assert.deepEqual(play.live().tracks.alpha, [release(9, '1.3.9', { releaseNotes: Object.entries(real).map(([language, { releaseNotes: text }]) => ({ language, text })) })]);

  const { output, summary } = await command(t, play, 'store-changes');
  assert.equal(output, 'changed=true\n');
  assert.match(summary, /after your approval:\n- English: title/);
  assert.deepEqual(play.live().listings, {}, 'nothing is sent before the approval');

  assert.match((await command(t, play, 'store')).summary, /sent to the store page/);
  for (const [language, { title, images }] of Object.entries(real)) {
    assert.equal(play.live().listings[language].title, title);
    for (const [type, files] of Object.entries(images)) {
      assert.deepEqual((play.live().listings[language].images[type] ?? []).map(({ sha256 }) => sha256), files.map(({ sha256 }) => sha256));
    }
  }
  assert.equal((await command(t, play, 'store-changes')).output, 'changed=false\n');

  await command(t, play, 'production', '1.3.9');
  assert.deepEqual(play.live().tracks.production, play.live().tracks.alpha);
});

test('the commands do not send a store page that breaks a rule', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'draf-play-'));
  const before = process.cwd();
  try {
    cpSync(join(root, 'src/store'), join(folder, 'src/store'), { recursive: true });
    writeFileSync(join(folder, 'src/store/nl-NL/title.txt'), 'x'.repeat(31));
    process.chdir(folder);
    for (const args of [['test', 'draf.aab', '9', '1.3.9'], ['store-changes'], ['store']]) {
      await assert.rejects(main(args, { GOOGLE_PLAY_KEY: key }, { fetch: () => assert.fail('no request') }), /title\.txt has 31 characters/);
    }
  } finally {
    process.chdir(before);
    rmSync(folder, { recursive: true, force: true });
  }
});

test('tells when Google gives images another fingerprint', async () => {
  assert.match(await updateStore(await google({ otherHash: true }).connect(), { pages }), /another fingerprint/);
  assert.doesNotMatch(await updateStore(await google().connect(), { pages }), /another fingerprint/);
});

test('moves exactly the asked version to production, with its notes', async () => {
  for (const name of ['1.3.9', '9 (1.3.9)']) {
    const tested = { ...release(9, name), releaseNotes: notes };
    const play = google({ tracks: { alpha: [tested], production: [release(5, '1.3.5')] } });
    assert.match(await moveToProduction(await play.connect(), { version: '1.3.9' }), /build 9, is sent to production/);
    assert.deepEqual(play.live().tracks, { alpha: [tested], production: [tested] });
    assert.deepEqual(play.calls, ['POST /', 'GET /tracks', 'GET /tracks', 'PUT /tracks/production',
      'POST :commit?changesInReviewBehavior=ERROR_IF_IN_REVIEW'], 'no new build');
  }
});

test('refuses production for a version that is not tested, or older', async () => {
  const setup = (alpha, production = []) => google({ tracks: { alpha: [alpha], production } });
  const work = (edit) => moveToProduction(edit, { version: '1.3.9' });
  await refuses(setup(release(10, '1.3.10')), work, /Draf 1\.3\.9 is not in the closed test\. It has: 1\.3\.10 \(completed\)/);
  await refuses(setup(release(9, '1.3.9', { status: 'draft' })), work, /not in the closed test/);
  await refuses(setup(release(9, '1.3.9'), [release(10, '1.3.10')]), work, /already has build 10/);
  const same = setup(release(9, '1.3.9'), [release(9, '1.3.9')]);
  assert.match(await work(await same.connect()), /already in production/);
});

test('says that production access may be missing', async () => {
  const refuse = (call) => (call === 'PUT /tracks/production' ? error(403, 'Not allowed') : null);
  await refuses(google({ refuse, tracks: { alpha: [release(9, '1.3.9')], production: [] } }), (edit) => moveToProduction(edit, { version: '1.3.9' }),
    /Not allowed\. Google may not have given production access yet/);
  await refuses(google({ tracks: { alpha: [release(9, '1.3.9')] } }), (edit) => moveToProduction(edit, { version: '1.3.9' }),
    /no track "production"\. It has: alpha\. Google may not have given production access yet/);
  const inReview = (call) => (call.includes(':commit') ? error(400, 'Changes are in review') : null);
  await refuses(google({ refuse: inReview, tracks: { alpha: [release(9, '1.3.9')], production: [] } }), (edit) => moveToProduction(edit, { version: '1.3.9' }),
    ({ message }) => message.endsWith('Changes are in review'));
});

test('only a completed release counts as already there', async () => {
  const older = release(8, '1.3.8');
  const works = {
    alpha: (edit) => uploadToTest(edit, bundle(9)),
    production: (edit) => moveToProduction(edit, { version: '1.3.9' }),
  };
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

test('without a key the automatic steps are skipped, and what the owner starts fails', () => {
  const script = fileURLToPath(new URL('google-play.mjs', import.meta.url));
  const run = (...args) => spawnSync(process.execPath, [script, ...args],
    { encoding: 'utf8', cwd: root, env: { PATH: process.env.PATH, GOOGLE_PLAY_KEY: '' } });
  for (const args of [['test', 'draf.aab', '9', '1.3.9'], ['store-changes']]) {
    const { status, stdout } = run(...args);
    assert.equal(status, 0);
    assert.match(stdout, /^::notice::GOOGLE_PLAY_KEY is not set/);
  }
  for (const args of [['store'], ['production', '1.3.9']]) {
    const { status, stderr } = run(...args);
    assert.equal(status, 1);
    assert.match(stderr, /GOOGLE_PLAY_KEY is not set/);
  }
  for (const args of [[], ['production', 'latest'], ['production'], ['test', 'draf.aab', 'x', '1.3.9'], ['other']]) assert.match(run(...args).stderr, /ERROR: Use:/);
});

const read = (name) => readFileSync(new URL(`../.github/workflows/${name}`, import.meta.url), 'utf8');
/** The jobs of a workflow by their name. */
const jobs = (name) => Object.fromEntries(read(name).split(/^jobs:\n/m)[1].split(/^(?=  [\w-]+:\n)/m).map((text) => [/^\s*([\w-]+):/.exec(text)?.[1], text]));

test('only workflows on main can get the key, and the owner approves what is public', () => {
  const environment = (job) => /^    environment: ([\w-]+)/m.exec(job)?.[1];
  const play = jobs('google-play.yml');
  const production = jobs('google-play-production.yml');
  const android = jobs('android.yml');
  for (const [name, job] of [play, production, android].flatMap(Object.entries)) {
    assert.equal(job.includes('secrets.GOOGLE_PLAY_KEY'), ['store-changes', 'store', 'production', 'google-play-test'].includes(name), name);
  }
  assert.equal(environment(play['store-changes']), 'google-play-test');
  assert.equal(environment(play.store), 'google-play');
  assert.equal(environment(production.production), 'google-play');
  assert.equal(environment(android['google-play-test']), 'google-play-test');
  for (const job of [play['store-changes'], production.production]) assert.match(job, /^    if: github\.ref == 'refs\/heads\/main'( && |$)/m);
  // Production has its own workflow, which only starts by hand, with a version, and is not cancelled by a newer run.
  assert.deepEqual(Object.keys(play), ['check', 'comment', 'store-changes', 'store']);
  const start = read('google-play-production.yml').split(/^jobs:/m)[0];
  assert.deepEqual([...start.split(/^on:\n/m)[1].split(/^permissions:/m)[0].matchAll(/^  (\w+):/gm)].map(([, event]) => event), ['workflow_dispatch']);
  assert.match(start, /^      version:\n(        .*\n)*        required: true$/m);
  assert.match(start, /^  cancel-in-progress: false$/m);
  assert.match(production.production, /needs: check\n[^]*run: node scripts\/google-play\.mjs production "\$VERSION"$/m);
  assert.match(play.store, /needs: store-changes/);
  assert.match(android['google-play-test'], /needs: \[build, release\]/);
  assert.match(play['store-changes'], /run: node scripts\/google-play\.mjs store-changes$/m);
  assert.match(play.store, /run: node scripts\/google-play\.mjs store$/m);
});

test('the workflows run the checks at the right moment', () => {
  const play = jobs('google-play.yml');
  const android = jobs('android.yml');
  // The store page is only asked for when it changed, and the closed test only after a release that worked.
  assert.match(play.store, /^    if: needs\.store-changes\.outputs\.changed == 'true'$/m);
  assert.match(play['store-changes'], /changed: \$\{\{ steps\.compare\.outputs\.changed \}\}[^]*- id: compare/);
  assert.doesNotMatch(android['google-play-test'], /^    if:/m);
  // Running an old run again must not bring back an older page.
  for (const job of [play['store-changes'], play.store]) assert.match(job, /^          ref: main\b/m);
  // All tags, because the notes are compared with those of the newest one.
  assert.match(android.test, /fetch-depth: 0 [^]*run: node scripts\/store\.mjs check-release$/m);
  assert.match(play.check, /run: node scripts\/store\.mjs check$/m);
  const events = read('google-play.yml').split(/^permissions:/m)[0];
  assert.match(events, /pull_request:\n    paths:\n      - src\/store\/\*\*\n/);
  assert.match(events, /push:\n    branches: \[main\]\n    paths:\n      - src\/store\/\*\*\n/);
});

/** The name of a workflow or job, as GitHub shows it. */
const shown = (text, indent = '') => new RegExp(`^${indent}name: (.+)$`, 'm').exec(text)?.[1];

test('workflows and jobs have the names from intent-029, and what looks them up by name finds them', () => {
  const folder = new URL('../.github/workflows/', import.meta.url);
  assert.deepEqual(Object.fromEntries(readdirSync(folder).map((file) => [file, shown(read(file))])), {
    'android.yml': 'Publish Android App',
    'google-play-production.yml': 'Publish Google Play Production',
    'google-play.yml': 'Publish Google Play Store Listing',
    'packages.yml': 'Security Scan Packages',
    'security.yml': 'Security Scan Code',
    'share.yml': 'Publish Web & API',
    'site.yml': 'Publish Project Website',
  });
  for (const file of readdirSync(folder)) {
    for (const [id, job] of Object.entries(jobs(file))) assert.match(shown(job, '    ') ?? '', /^[A-Z][a-z]+ \w+/, `${file}: ${id}`);
  }
  // Without these two, the scan after a release never starts, or never sees that a package stopped one.
  const scan = read('packages.yml');
  assert.equal(/^    workflows: \[(.+?)\]/m.exec(scan)[1], shown(read('android.yml')));
  assert.equal(/select\(\.name == "(.+?)"\)/.exec(scan)[1], shown(jobs('android.yml').packages, '    '));
});

test('a pull request keeps one comment, and none is added when GitHub fails', { skip: process.platform === 'win32' }, () => {
  const step = /^        run: \|\n((?: {10}.*\n)+)/m.exec(jobs('google-play.yml').comment)[1].replace(/^ {10}/gm, '');
  const folder = mkdtempSync(join(tmpdir(), 'draf-comment-'));
  try {
    const bin = join(folder, 'bin');
    mkdirSync(bin);
    const stub = (name, text) => {
      writeFileSync(join(bin, name), `#!/bin/bash\n${text}\n`);
      chmodSync(join(bin, name), 0o755);
    };
    stub('git', 'echo base');
    stub('node', 'echo "$@"');
    stub('gh', 'if [ "$2" = --paginate ]; then printf "%b" "$IDS"; exit "$LIST_STATUS"; fi; echo "$3 $4"');
    // Like GitHub runs a step.
    const run = (IDS, LIST_STATUS = '0') => spawnSync('/bin/bash', ['-e', '-c', step], { encoding: 'utf8',
      env: { PATH: `${bin}:/usr/bin:/bin`, RUNNER_TEMP: folder, GITHUB_REPOSITORY: 'o/r', PR: '5', IDS, LIST_STATUS } });
    assert.equal(run('').stdout, 'POST repos/o/r/issues/5/comments\n');
    assert.equal(readFileSync(join(folder, 'comment.md'), 'utf8'), 'scripts/store.mjs comment base\n');
    assert.equal(run('11\\n12\\n').stdout, 'PATCH repos/o/r/issues/comments/11\n');
    const failed = run('', '1');
    assert.equal(failed.stdout, '');
    assert.notEqual(failed.status, 0);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});
