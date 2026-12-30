import { describe, expect, it } from 'vitest';
import { cleanGearName, GEAR_KINDS, parseStartKm, readGear, sortGear, totalOf, type Gear } from '../../src/core/gear';
import { GEAR_ICONS } from '../../src/core/gearIcons';

const gear = (over: Partial<Gear> = {}): Gear => ({ id: 'g', kind: 'bike', name: null, startKm: 0, isHidden: false, changedAt: 5, ...over });

it('has an icon for every kind, each a different one', () => {
  expect(Object.keys(GEAR_ICONS)).toEqual([...GEAR_KINDS]);
  expect(new Set(Object.values(GEAR_ICONS)).size).toBe(7);
});

describe('a name', () => {
  it.each([
    ['  Zwarte   flits ', 'Zwarte flits'], ['a,b\nc', 'a b c'], ['', null], [' ,\n', null], ['\u200B\uFE0F', null],
    ['\u202Eabc\uD800', 'abc'], ['x'.repeat(31), 'x'.repeat(30)], ['🐴'.repeat(31), '🐴'.repeat(30)], [`${'x'.repeat(29)} y`, 'x'.repeat(29)],
  ])('%j becomes %j', (typed, stored) => expect(cleanGearName(typed)).toBe(stored));
});

it.each([
  ['', 0], [' ', 0], ['0', 0], ['3200', 3200], [' 007 ', 7], ['999999', 999_999], ['1000000', null], ['-1', null], ['3.200', null], ['3,2', null],
  ['1e3', null], ['km', null], ['٣', null],
])('reads the starting distance %j as %j', (typed, km) => expect(parseStartKm(typed)).toBe(km));

it('counts the starting distance with the activities', () => expect(totalOf({ startKm: 3200, distanceM: 12_345 })).toBe(3_212_345));

it('sorts by kind and then by name', () => {
  const sorted = sortGear([gear({ id: 'o', kind: 'other' }), gear({ id: 'b', name: 'B' }), gear({ id: 'a', name: 'A' }), gear({ id: 'n' }), gear({ id: 's', kind: 'shoes', name: 'Z' })]);
  expect(sorted.map(({ id }) => id)).toEqual(['s', 'n', 'a', 'b', 'o']);
});

describe('from a file', () => {
  it('is the same when it is right', () => {
    const right = gear({ name: 'Flits', startKm: 12, isHidden: true });
    expect(readGear(JSON.parse(JSON.stringify(right)))).toEqual(right);
  });

  it('keeps what is right, and makes the rest safe', () => {
    expect(readGear({ id: 'g', kind: 'rocket', name: 'a,b', startKm: -3, isHidden: 'yes', changedAt: 1.5, more: 1 }))
      .toEqual(gear({ kind: 'other', name: 'a b', changedAt: 0 }));
    expect(readGear({ id: 'g' })).toEqual(gear({ kind: 'other', changedAt: 0 }));
  });

  it.each([null, undefined, 'bike', 3, [], {}, { id: '' }, { id: 3, kind: 'bike' }, { id: 'x'.repeat(101) }])('is nothing without an id: %j', (value) =>
    expect(readGear(value)).toBeNull());
});
