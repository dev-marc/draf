// Checks the pages of the store images, and draws them. Run: node --test scripts/store-images.test.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { colors } from '../src/app/src/ui/tokens.ts';
import { ICONS } from '../src/app/src/ui/icons.ts';
import { LANGUAGES, pageOf, SCREENS } from '../src/store-images/screens.mjs';
import { TITLES } from '../src/store-images/texts.mjs';
import { drawStore } from './store-images.mjs';
import { LANGUAGES as STORE_LANGUAGES, readStore } from './store.mjs';

test('has a page for each screen in each language of the store', () => {
  assert.deepEqual(LANGUAGES, Object.keys(STORE_LANGUAGES));
  for (const screen of SCREENS) assert.deepEqual(Object.keys(TITLES[screen]), LANGUAGES);
});

test('the texts, colours and icons are those of the app', () => {
  for (const [language, file] of [['en-US', 'en'], ['nl-NL', 'nl']]) {
    const texts = JSON.parse(readFileSync(new URL(`../src/app/src/locales/${file}.json`, import.meta.url), 'utf8'));
    const page = (screen) => pageOf(screen, language, 'style.css');
    assert.ok(page('4-list').includes(texts.list.title));
    assert.ok(page('5-image').includes(texts.share.trim));
    // The share button has the image behind and the share icon in front.
    const activity = page('3-activity');
    assert.ok(activity.indexOf(ICONS.image) > 0 && activity.indexOf(ICONS.share) > activity.indexOf(ICONS.image));
    for (const screen of SCREENS) {
      assert.ok(page(screen).includes(`--lime:${colors.lime}`));
      assert.doesNotMatch(page(screen), /undefined|NaN|\{\{|https?:/, 'no missing value, and nothing from the internet');
    }
  }
});

const browser = process.env.CHROME ?? 'google-chrome';
const hasBrowser = spawnSync(browser, ['--version']).status === 0;

// On GitHub the browser must be there: skipping would hide that nothing was drawn.
test('draws images that Google accepts, and the same ones each time', { skip: !hasBrowser && !process.env.CI && 'no browser' }, async () => {
  const folder = mkdtempSync(join(tmpdir(), 'draf-images-test-'));
  try {
    const [one, two] = [join(folder, 'one'), join(folder, 'two')];
    assert.equal(await drawStore(one), 12);
    await drawStore(two);
    assert.deepEqual(readStore(one).problems, []);
    for (const language of LANGUAGES) {
      const shots = readdirSync(join(one, language, 'phone'));
      assert.deepEqual(shots, SCREENS.map((screen) => `${screen}.png`));
      for (const shot of shots) assert.ok(readFileSync(join(one, language, 'phone', shot)).equals(readFileSync(join(two, language, 'phone', shot))), `${language} ${shot}`);
    }
    await assert.rejects(drawStore(one), /already exists/);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});
