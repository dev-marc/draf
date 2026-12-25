import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { createSqlRunStore } from '../../src/data/sqlRunStore';
import { openDb } from '../support/nodeSqlite';

it('is needed on a new install until it is finished', () => {
  const db = openDb(':memory:');
  expect(createSqlRunStore(db).needsOnboarding()).toBe(true);
  // Closed halfway.
  const store = createSqlRunStore(db);
  expect(store.needsOnboarding()).toBe(true);
  store.finishOnboarding();
  expect(store.needsOnboarding()).toBe(false);
  expect(createSqlRunStore(db).needsOnboarding()).toBe(false);
});

it('is still needed when the first launch was cut off, wherever that was', () => {
  let cuts = 0;
  for (let last = 0; ; last++) {
    const db = openDb(':memory:');
    let writes = 0;
    const count = () => {
      if (writes++ === last) throw new Error('cut off');
    };
    const cutOff = {
      ...db,
      execSync: (sql: string) => { count(); db.execSync(sql); },
      runSync: (sql: string, params: (string | number | null)[]) => { count(); db.runSync(sql, params); },
    };
    try {
      createSqlRunStore(cutOff);
      break;
    } catch (error) {
      expect(error).toEqual(new Error('cut off'));
      cuts++;
    }
    expect(createSqlRunStore(db).needsOnboarding(), `cut off at write ${last}`).toBe(true);
  }
  expect(cuts).toBeGreaterThan(5);
});

// Earlier versions wrote no value for the onboarding. The schemas are those of version 1, 2 and 3.
it.each([1, 2, 3])('is never needed after an update from schema %i without any activities', (version) => {
  const source = readFileSync(new URL('../../src/data/sqlRunStore.ts', import.meta.url), 'utf8');
  const list = source.slice(source.indexOf('const MIGRATIONS = ['), source.indexOf('\n];'));
  const migrations = [...list.matchAll(/`([^`]+)`|'(ALTER [^']+)'/g)].map((m) => m[1] ?? m[2]!);
  expect(migrations.length).toBeGreaterThanOrEqual(3);
  const db = openDb(':memory:');
  migrations.slice(0, version).forEach((sql) => db.execSync(sql));
  db.execSync(`PRAGMA user_version = ${version}`);
  expect(createSqlRunStore(db).needsOnboarding()).toBe(false);
});
