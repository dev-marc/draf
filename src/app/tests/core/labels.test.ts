import { describe, expect, it } from 'vitest';
import { cleanLabel, findLabel, MAX_LABEL_LENGTH, readLabels, sortLabels } from '../../src/core/labels';

const STANDARD = { 'draf:race': ['Race', 'Wedstrijd'], 'draf:recovery': ['Recovery', 'Herstel'] };

describe('a label that was typed', () => {
  it.each([
    ['  Long   run ', 'Long run'], ['5,10, or 15', '5 10 or 15'], ['With\nKim', 'With Kim'], ['Zoë 🏃', 'Zoë 🏃'],
    ['', null], [' , ,', null], ['\u200B\u200D', null], ['\uD83C', null],
  ])('%j is stored as %j', (input, expected) => expect(cleanLabel(input)).toBe(expected));

  it('has at most 20 characters, and never half an emoji', () => {
    expect(cleanLabel('a'.repeat(30))).toBe('a'.repeat(MAX_LABEL_LENGTH));
    expect(cleanLabel('🏃'.repeat(30))).toBe('🏃'.repeat(MAX_LABEL_LENGTH));
  });

  it.each([
    ['long RUN', 'Long run'], ['wedstrijd', 'draf:race'], ['RACE', 'draf:race'], ['Herstel', 'draf:recovery'], ['draf:race', 'draf:race'],
    ['zoe\u0308', 'Zoë'], ['Interval', 'Interval'], ['  ', null],
  ])('%j means %j', (input, expected) => expect(findLabel(input, ['Long run', 'Zoë'], STANDARD)).toBe(expected));
});

it('has the standard labels first and then the others by alphabet', () => {
  expect(sortLabels(['Trail', 'draf:recovery', 'été', 'Alps', 'draf:race'])).toEqual(['draf:race', 'draf:recovery', 'Alps', 'été', 'Trail']);
});

describe('labels in a file', () => {
  it.each([[undefined], [null], ['Race'], [{ 0: 'Race' }], [7]])('are none when they are wrong: %j', (value) => expect(readLabels(value)).toEqual([]));

  it('are kept as far as they are right, once, and at most three', () => {
    expect(readLabels([7, null, '', 'Long run', 'LONG RUN', 'draf:race', 'x'.repeat(99), 'One too many']))
      .toEqual(['draf:race', 'Long run', 'x'.repeat(20)]);
  });
});
