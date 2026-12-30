import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';
import { ACTIVITY_TYPES } from '../../src/core/activityType';
import { renderWatchRules, WATCH_TYPES } from '../support/watchRules';

const FILE = fileURLToPath(new URL('../../../../tests/fixtures/synthetic/watch-rules.txt', import.meta.url));

it('the file for the watch app has the results of these rules', () => {
  const text = renderWatchRules();
  if (process.env.UPDATE_WATCH_RULES) writeFileSync(FILE, text);
  expect(readFileSync(FILE, 'utf8').replaceAll('\r\n', '\n')).toBe(text);
});

it('the watch has every type except swimming', () => {
  expect(ACTIVITY_TYPES.filter((type) => !WATCH_TYPES.includes(type))).toEqual(['swimming']);
});
