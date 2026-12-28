// Checks the rules for the store page of Google Play. Run: node --test scripts/store.test.mjs
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { changesSince, commentText, FOLDER, MARK, mustBeRight, oldNotes, readStore, taggedNotes } from './store.mjs';

const real = fileURLToPath(new URL(`../${FOLDER}`, import.meta.url));

/** The start of a PNG, which is all that is read, and then as many bytes as asked. */
function png(width, height, length = 24) {
  const bytes = Buffer.alloc(length);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]).copy(bytes);
  bytes.write('IHDR', 12, 'latin1');
  bytes.writeUInt32BE(width, 16);
  bytes.writeUInt32BE(height, 20);
  return bytes;
}

/** Runs `work` in a copy of the repository with only the real store page. */
function inCopy(work) {
  const root = mkdtempSync(join(tmpdir(), 'draf-store-'));
  try {
    const store = join(root, FOLDER);
    cpSync(real, store, { recursive: true });
    const write = (path, content) => {
      mkdirSync(dirname(join(store, path)), { recursive: true });
      writeFileSync(join(store, path), content);
    };
    return work({ root, store, write, remove: (path) => rmSync(join(store, path), { recursive: true }) });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

const problemsAfter = (change) => inCopy((copy) => {
  change(copy);
  return readStore(copy.store).problems;
});

test('the real store page follows all rules, in both languages', () => {
  const { pages, problems } = readStore(real);
  assert.deepEqual(problems, []);
  assert.deepEqual(Object.keys(pages), ['en-US', 'nl-NL']);
  for (const { images } of Object.values(pages)) {
    assert.deepEqual(Object.keys(images), ['icon', 'featureGraphic', 'phoneScreenshots', 'sevenInchScreenshots', 'tenInchScreenshots']);
    // Google shows them in this order.
    assert.match(images.phoneScreenshots[0].path, /\/phone\/1-/);
    // The owner presents Draf for phones only.
    assert.deepEqual([images.sevenInchScreenshots, images.tenInchScreenshots], [[], []]);
  }
});

test('refuses each wrong image, and names it', () => {
  const MB = 1024 * 1024;
  const cases = [
    ['icon.png', png(1024, 1024), 'icon.png is 1024 × 1024, but must be 512 × 512.'],
    ['icon.png', png(512, 512, MB + 1), 'icon.png is larger than 1 MB.'],
    ['icon.png', Buffer.from([0xff, 0xd8, 0xff, 0xe0]), 'icon.png is not a PNG file.'],
    ['nl-NL/feature-graphic.png', png(1200, 630), 'nl-NL/feature-graphic.png is 1200 × 630, but must be 1024 × 500.'],
    ['nl-NL/feature-graphic.png', png(1024, 500, 15 * MB + 1), 'nl-NL/feature-graphic.png is larger than 15 MB.'],
    ['en-US/phone/1-record.png', png(1080, 1921), 'en-US/phone/1-record.png is 1080 × 1921, but must be 9:16 or 16:9.'],
    ['en-US/phone/1-record.png', png(270, 480), 'en-US/phone/1-record.png is 270 × 480, but each side must be 320 to 3840 pixels.'],
    ['en-US/phone/1-record.png', png(2250, 4000), 'en-US/phone/1-record.png is 2250 × 4000, but each side must be 320 to 3840 pixels.'],
    ['en-US/phone/1-record.png', png(1080, 1920, 8 * MB + 1), 'en-US/phone/1-record.png is larger than 8 MB.'],
    ['en-US/tablet-7-inch/1-record.png', Buffer.from('text'), 'en-US/tablet-7-inch/1-record.png is not a PNG file.'],
    ['nl-NL/tablet-10-inch/1-record.png', png(900, 1600), 'nl-NL/tablet-10-inch/1-record.png is 900 × 1600, but each side must be 1080 to 7680 pixels.'],
  ];
  for (const [path, bytes, problem] of cases) assert.deepEqual(problemsAfter(({ write }) => write(path, bytes)), [problem]);
});

test('accepts images at the limits, also on their side', () => {
  assert.deepEqual(problemsAfter(({ write }) => {
    write('icon.png', png(512, 512, 1024 * 1024));
    write('en-US/phone/1-record.png', png(3840, 2160, 8 * 1024 * 1024));
    write('en-US/phone/2-types.png', png(324, 576));
    write('en-US/tablet-10-inch/1-record.png', png(4320, 7680));
  }), []);
});

test('refuses missing files, wrong numbers of screenshots and unknown files', () => {
  assert.deepEqual(problemsAfter(({ remove }) => remove('icon.png')), ['icon.png is missing.']);
  assert.deepEqual(problemsAfter(({ remove }) => remove('en-US/feature-graphic.png')), ['en-US/feature-graphic.png is missing.']);
  assert.deepEqual(problemsAfter(({ remove }) => remove('en-US/phone')), ['en-US/phone has 0 screenshots, but must have 2 to 8.']);
  for (const device of ['phone', 'tablet-7-inch', 'tablet-10-inch']) {
    assert.deepEqual(problemsAfter(({ write, store }) => {
      rmSync(join(store, 'nl-NL', device), { recursive: true, force: true });
      for (let n = 1; n <= 9; n++) write(`nl-NL/${device}/${n}.png`, png(1080, 1920));
    }),
      [`nl-NL/${device} has 9 screenshots, but must have 2 to 8.`.replace('2 to', device === 'phone' ? '2 to' : '0 to')]);
  }
  assert.match(problemsAfter(({ write }) => write('en-US/tablet.png', '')).join(), /^en-US\/tablet\.png is not a file of the store page/);
  assert.match(problemsAfter(({ store }) => mkdirSync(join(store, 'de-DE'))).join(), /^de-DE is not a file of the store page/);
  assert.equal(problemsAfter(({ remove }) => remove('nl-NL')).length, 6);
});

test('refuses a missing, empty or too long text', () => {
  for (const [file, max] of [['title', 30], ['short-description', 80], ['full-description', 4000], ['release-notes', 500]]) {
    const path = `nl-NL/${file}.txt`;
    assert.deepEqual(problemsAfter(({ remove }) => remove(path)), [`${path} is missing or empty.`]);
    assert.deepEqual(problemsAfter(({ write }) => write(path, ' \n')), [`${path} is missing or empty.`]);
    assert.deepEqual(problemsAfter(({ write }) => write(path, `${'é'.repeat(max)}\r\n`)), []);
    assert.deepEqual(problemsAfter(({ write }) => write(path, 'é'.repeat(max + 1))), [`${path} has ${max + 1} characters, but at most ${max} are allowed.`]);
  }
  assert.throws(() => mustBeRight(['one.', 'two.']), /- one\.\n- two\./);
});

function gitIn(root) {
  const git = (...args) => execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid',
    '-c', 'commit.gpgsign=false', '-c', 'tag.gpgsign=false', ...args], { cwd: root, encoding: 'utf8', stdio: 'pipe' });
  const commit = () => {
    git('add', '-A');
    git('commit', '--allow-empty', '--no-verify', '-m', 'change');
    return git('rev-parse', 'HEAD').trim();
  };
  git('init', '-b', 'main');
  return { git, commit };
}

test('a release needs new notes in each language', () => inCopy(({ root, write }) => {
  const { git, commit } = gitIn(root);
  commit();
  assert.throws(() => oldNotes(root), /no version tags/);
  git('tag', 'v1.3.10');
  // Newer by date, but not by number.
  write('en-US/release-notes.txt', 'Older.');
  commit();
  git('tag', 'v1.3.9');
  assert.deepEqual(oldNotes(root), ['nl-NL/release-notes.txt is the same as in v1.3.10. Write what is new in this version.']);
  write('nl-NL/release-notes.txt', 'Nieuw.\r\n');
  assert.deepEqual(oldNotes(root), []);
  commit();
  git('tag', 'v1.3.11');
  assert.equal(oldNotes(root).length, 2);
}));

test('a version from before the store page has no notes to compare with', () => inCopy(({ root, store }) => {
  const { git, commit } = gitIn(root);
  renameSync(store, join(root, 'away'));
  commit();
  git('tag', 'v1.3.6');
  renameSync(join(root, 'away'), store);
  commit();
  assert.deepEqual(oldNotes(root), []);
}));

test('the comment tells what was added, changed and removed', () => inCopy(({ root, store, write, remove }) => {
  const { commit } = gitIn(root);
  const base = commit();
  write('icon.png', png(512, 512));
  write('en-US/phone/7-new one.png', png(1080, 1920));
  remove('nl-NL/phone/6-stats.png');
  write('nl-NL/short-description.txt', 'Anders.');
  write('nl-NL/release-notes.txt', 'Nieuw.');
  writeFileSync(join(root, 'other.txt'), 'Not on the store page.');
  commit();
  const { pages } = readStore(store);
  const text = commentText(changesSince(base, root), pages, { before: 'https://x/old', after: 'https://x/new' });
  assert.ok(text.startsWith(MARK));
  assert.match(text, /\*\*Google Play:\*\* 3 images and 1 text of the store page/);
  assert.deepEqual(text.split('\n').filter((line) => line.startsWith('- ')), [
    '- Added: [phone, English, `7-new one.png`](https://x/new/src/store/en-US/phone/7-new%20one.png)',
    '- Changed: [icon](https://x/new/src/store/icon.png)',
    '- Removed: [phone, Dutch, `6-stats.png`](https://x/old/src/store/nl-NL/phone/6-stats.png)',
    '- Changed: [short description, Dutch](https://x/new/src/store/nl-NL/short-description.txt)',
  ]);
  assert.ok(text.includes('<nl-NL>\nNieuw.\n</nl-NL>'));
}));

test('the comment says so when only the release notes changed', () => inCopy(({ root, store, write }) => {
  const { commit } = gitIn(root);
  const base = commit();
  write('en-US/release-notes.txt', 'New.');
  commit();
  const text = commentText(changesSince(base, root), readStore(store).pages, { before: '', after: '' });
  assert.match(text, /no changes to the store page/);
  assert.doesNotMatch(text, /approval/);
  assert.ok(text.includes('<en-US>\nNew.\n</en-US>\n<nl-NL>'));
}));

test('the notes have the format of the Play Console', () => {
  assert.equal(taggedNotes({ 'en-US': { releaseNotes: 'A\nB' }, 'nl-NL': { releaseNotes: 'C' } }), '<en-US>\nA\nB\n</en-US>\n<nl-NL>\nC\n</nl-NL>');
});

const command = (root, name) =>
  spawnSync(process.execPath, [fileURLToPath(new URL('store.mjs', import.meta.url)), name], { cwd: root, encoding: 'utf8' });

test('only the check of a release refuses old notes', () => inCopy(({ root, write, remove }) => {
  const { git, commit } = gitIn(root);
  commit();
  git('tag', 'v1.3.7');
  const { status, stderr } = command(root, 'check-release');
  assert.equal(status, 1);
  assert.match(stderr, /en-US\/release-notes\.txt is the same as in v1\.3\.7.*\n- nl-NL\/release-notes\.txt is the same/);
  assert.equal(command(root, 'check').status, 0);
  write('en-US/release-notes.txt', 'New.');
  write('nl-NL/release-notes.txt', 'Nieuw.');
  assert.equal(command(root, 'check-release').status, 0);
  remove('icon.png');
  assert.match(command(root, 'check-release').stderr, /icon\.png is missing/);
}));

test('the command fails with every problem', () => inCopy(({ root, remove }) => {
  const run = () => command(root, 'check');
  assert.equal(run().status, 0);
  remove('icon.png');
  remove('en-US/title.txt');
  const { status, stderr } = run();
  assert.equal(status, 1);
  assert.match(stderr, /icon\.png is missing\.\n- en-US\/title\.txt is missing/);
}));
