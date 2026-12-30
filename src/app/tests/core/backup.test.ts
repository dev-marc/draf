import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  backupFileName, createPassword, freeFileName, exportPasswordName, isSamePassword, normalizePassword, parseRun,
  serializeRun, shouldRemind,
} from '../../src/core/backup';
import { ACTIVITY_TYPES } from '../../src/core/activityType';
import { fixAt, runData, T0 } from '../support/fixtures';

const DAY = 24 * 60 * 60 * 1000;
const password = () => createPassword([randomUUID(), randomUUID()]);

describe('password', () => {
  it('has 25 characters in five groups, without I, O, 0 and 1', () => {
    for (let i = 0; i < 500; i++) expect(password()).toMatch(/^([A-HJ-NP-Z2-9]{5}-){4}[A-HJ-NP-Z2-9]{5}$/);
  });

  it('uses all 32 characters equally at every position, so no fixed UUID digit gets in', () => {
    const n = 16_000;
    const counts = Array.from({ length: 25 }, () => new Map<string, number>());
    for (let i = 0; i < n; i++) [...password().replaceAll('-', '')].forEach((c, p) => counts[p]!.set(c, (counts[p]!.get(c) ?? 0) + 1));
    for (const position of counts) {
      expect(position.size).toBe(32);
      // 500 expected; seven standard deviations.
      for (const count of position.values()) expect(Math.abs(count - n / 32)).toBeLessThan(155);
    }
  });

  it('refuses a source that is not a random UUID', () => {
    expect(() => createPassword(['', ''])).toThrow();
    expect(() => createPassword([randomUUID(), '6ba7b810-9dad-11d1-80b4-00c04fd430c8'])).toThrow();
  });

  it.each([' k7m2p-9xq4t-hb3wn-r6vdj-2fyca\n', 'K7M2P9XQ4THB3WNR6VDJ2FYCA', 'K7M2P 9XQ4T HB3WN R6VDJ 2FYCA'])(
    'corrects the input %j', (input) => {
      expect(normalizePassword(input)).toBe('K7M2P-9XQ4T-HB3WN-R6VDJ-2FYCA');
    });

  it('accepts only the whole password', () => {
    const p = 'K7M2P-9XQ4T-HB3WN-R6VDJ-2FYCA';
    expect([p, ' k7m2p 9xq4t hb3wn r6vdj 2fyca\n', 'K7M2P9XQ4THB3WNR6VDJ2FYCA'].map((s) => isSamePassword(p, s))).toEqual([true, true, true]);
    expect(['', '-', '2FYCA', p.slice(0, -1), `${p}A`, p.replace('9', '8')].filter((s) => isSamePassword(p, s))).toEqual([]);
  });

  it('has a name with the local date and time', () => {
    const at = Date.UTC(2026, 11, 24, 23, 30, 59);
    expect(exportPasswordName(at, 60)).toBe('Draf export 2026-12-25 00:30');
    expect(exportPasswordName(at, -300)).toBe('Draf export 2026-12-24 18:30');
  });
});

describe('file name', () => {
  it('has the local date', () => {
    const at = Date.UTC(2026, 11, 24, 23, 30);
    expect(backupFileName(at, 60)).toBe('draf-export-2026-12-25.zip');
    expect(backupFileName(at, -300)).toBe('draf-export-2026-12-24.zip');
  });

  it('never replaces a file that is already there', () => {
    expect(freeFileName('a.zip', ['b.zip'])).toBe('a.zip');
    expect(freeFileName('a.zip', ['a.zip', 'a-2.zip'])).toBe('a-3.zip');
  });
});

describe('reminder', () => {
  it('starts at five runs', () => {
    expect([0, 4, 5, 6].map((n) => shouldRemind(n))).toEqual([false, false, true, true]);
  });
});

describe('the data of a run', () => {
  const data = () => {
    const d = runData('finished', [
      { startedAt: T0, endedAt: T0 + 5000, fixes: [
        fixAt(1000, 1 / 3), fixAt(2000.5, 2, { alt: null, mslAlt: null, acc: null }), fixAt(3000, 0.1 + 0.2, { acc: 95.123456789 })] },
      { startedAt: T0 + 9000, endedAt: T0 + 9000, fixes: [] },
    ]);
    Object.assign(d.run, { endedAt: T0 + 9000, elapsedMs: 5000, distanceM: 1.1 * 3, pointCount: 2 });
    return d;
  };

  it('comes back exactly', () => {
    expect(parseRun(serializeRun(data()))).toEqual(data());
  });

  it('has no moving time, so that the file is the same as before and a restored run is analysed again', () => {
    const analysed = data();
    analysed.run.movingS = 4;
    expect(serializeRun(analysed)).toBe(serializeRun(data()));
    expect(serializeRun(analysed)).not.toContain('moving');
    expect(parseRun(serializeRun(analysed)).run.movingS).toBeNull();
  });

  it('has a description only when there is one, and a strange one does not cost the run', () => {
    const described = data();
    described.run.description = 'Windy.\nWith Kim.';
    expect(JSON.parse(serializeRun(data())).run).not.toHaveProperty('description');
    expect(parseRun(serializeRun(described))).toEqual(described);
    for (const [wrong, expected] of [[5, null], [' \n ', null], [null, null], [' a\r\nb ', 'a\nb'], ['x'.repeat(999), 'x'.repeat(500)]]) {
      expect(parseRun(change((f) => { f.run.description = wrong; })).run.description).toBe(expected);
    }
  });

  it('has a name only when the runner chose one, so that older versions read the same file as before', () => {
    const named = data();
    named.run.name = 'Hills';
    expect(JSON.parse(serializeRun(data())).run).not.toHaveProperty('name');
    expect(parseRun(serializeRun(named))).toEqual(named);
  });

  it('has the type, and is road running with an unknown type or without one', () => {
    for (const type of ACTIVITY_TYPES) {
      const activity = data();
      activity.run.type = type;
      expect(parseRun(serializeRun(activity))).toEqual(activity);
    }
    for (const type of [undefined, null, 'rowing', 3]) expect(parseRun(change((f) => { f.run.type = type; })).run.type).toBe('road');
  });

  const change = (edit: (file: any) => void) => {
    const file = JSON.parse(serializeRun(data()));
    edit(file);
    return JSON.stringify(file);
  };

  it.each<[string, (f: any) => void]>([
    ['no run', (f) => { delete f.run; }],
    ['no id', (f) => { f.run.id = ''; }],
    ['a start time that is no date', (f) => { f.run.startedAt = 1e17; }],
    ['no end', (f) => { f.run.endedAt = null; }],
    ['a time zone offset that breaks the list', (f) => { f.run.utcOffsetMin = 1e12; }],
    ['a distance as text', (f) => { f.run.distanceM = '3'; }],
    ['no segments', (f) => { f.segments = []; }],
    ['the same segment twice', (f) => { f.segments[1].seq = 0; }],
    ['a segment without end', (f) => { f.segments[0].endedAt = null; }],
    ['a latitude of 91', (f) => { f.segments[0].fixes[0][1] = 91; }],
    ['a point that is too short', (f) => { f.segments[0].fixes[0].length = 5; }],
    ['points with the same time', (f) => { f.segments[0].fixes[1][0] = f.segments[0].fixes[0][0]; }],
    ['format 0', (f) => { f.format = 0; }],
  ])('is refused with %s', (_, edit) => {
    expect(() => parseRun(change(edit))).toThrow('damaged');
  });

  it.each([[5, null], ['  ', null], [null, null], [' a\nb ', 'a b'], ['x'.repeat(99), 'x'.repeat(60)]])('is restored with a strange name %j', (name, expected) => {
    expect(parseRun(change((f) => { f.run.name = name; })).run.name).toBe(expected);
  });

  it.each(['', '{', 'null', '[]', '"x"'])('is refused when the file holds %j', (text) => {
    expect(() => parseRun(text)).toThrow('damaged');
  });

  it('is recognised as coming from a newer version', () => {
    expect(() => parseRun(change((f) => { f.format = 2; delete f.run; }))).toThrow('tooNew');
  });
});
