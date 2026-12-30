import { expect, it } from 'vitest';
import { ACTIVITY_TYPES, type ActivityType } from '../../src/core/activityType';
import { cleanDescription, cleanName, defaultName, MAX_DESCRIPTION_LENGTH, MAX_NAME_LENGTH, nameOf } from '../../src/core/runName';

const run = (id: string, hour: number, utcOffsetMin = 0, type: ActivityType = 'road') => ({ id, type, startedAt: Date.UTC(2026, 11, 20, hour), utcOffsetMin });
const NAMES: Record<string, string[]> = {
  sunrise: ['Sunrise Run', 'Rooster Run', 'Dawn Run', 'Espresso Run'],
  morning: ['Morning Run', 'Coffee Run', 'Fresh Run', 'Kickstart Run'],
  lunch: ['Lunch Run', 'Noon Run', 'Sandwich Run', 'Recharge Run'],
  afternoon: ['Afternoon Run', 'Daylight Run', 'Escape Run', 'Cruise Run'],
  evening: ['Sunset Run', 'Evening Run', 'Twilight Run', 'Unwind Run'],
  night: ['Midnight Run', 'Moonlight Run', 'Owl Run', 'Starlight Run'],
};

it.each([
  [0, 'night'], [4, 'night'], [5, 'sunrise'], [8, 'sunrise'], [9, 'morning'], [11, 'morning'], [12, 'lunch'], [13, 'lunch'],
  [14, 'afternoon'], [17, 'afternoon'], [18, 'evening'], [21, 'evening'], [22, 'night'], [23, 'night'],
])('has all names of the part of the day at %i hours', (hour, part) => {
  const counts = new Map<string, number>();
  for (let i = 0; i < 400; i++) {
    const name = defaultName(run(`run-${i}`, hour));
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  expect([...counts.keys()].sort()).toEqual([...NAMES[part]!].sort());
  expect(Math.min(...counts.values())).toBeGreaterThan(50);
});

it('goes by the clock of the place where the run started', () => {
  expect(NAMES.evening).toContain(defaultName(run('a', 13, 330)));
  expect(NAMES.night).toContain(defaultName(run('a', 3, -300)));
});

it('never changes, not even in a later version', () => {
  expect([1, 2, 3, 4].map((n) => defaultName(run(`run-${n}`, 7)))).toMatchInlineSnapshot(`
    [
      "Dawn Run",
      "Espresso Run",
      "Dawn Run",
      "Espresso Run",
    ]
  `);
});

it('ends with a word for the type, and otherwise stays the same', () =>
  expect(ACTIVITY_TYPES.map((type) => defaultName(run('run-1', 7, 0, type)))).toEqual(['Dawn Run', 'Dawn Run', 'Dawn Bootcamp', 'Dawn Walk', 'Dawn Ride', 'Dawn Ride', 'Dawn Swim', 'Dawn Activity']));

it('uses the name that the runner chose', () => expect(nameOf({ ...run('a', 7), name: 'Hills' })).toBe('Hills'));

it.each([
  ['  Hills   at noon ', 'Hills at noon'], ['a\nb\tc', 'a b c'], ['Rondje één 🏃🏽‍♀️', 'Rondje één 🏃🏽‍♀️'], ['x\u202Ey', 'x y'],
  ['', null], ['   ', null], ['\n', null], ['\u200B\uFEFF', null],
])('cleans %j', (typed, name) => expect(cleanName(typed)).toBe(name));

it('cuts a long name off without breaking a character', () => {
  expect(cleanName('🏃'.repeat(100))).toBe('🏃'.repeat(MAX_NAME_LENGTH));
});

it.each([
  ['  Windy.\r\nWith Kim. ', 'Windy.\nWith Kim.'], ['a\n\n\n\nb', 'a\n\nb'], ['a\tb\u0000', 'a b'], ['x\u202Ey', 'x y'], ['a  \nb', 'a\nb'],
  ['', null], [' \n \n', null], ['\u200B\n\uFEFF', null],
])('cleans the description %j, and keeps its lines', (typed, text) => expect(cleanDescription(typed)).toBe(text));

it('cuts a long description off without breaking a character', () => {
  expect(cleanDescription('🏃'.repeat(600))).toBe('🏃'.repeat(MAX_DESCRIPTION_LENGTH));
});
