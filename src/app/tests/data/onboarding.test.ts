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

// Earlier versions wrote no value for the onboarding. The schemas are those of version 1, 2 and 3.
it.each([1, 2, 3])('is never needed after an update from schema %i without any activities', (version) => {
  const source = readFileSync(new URL('../../src/data/sqlRunStore.ts', import.meta.url), 'utf8');
  const list = source.slice(source.indexOf('const MIGRATIONS = ['), source.indexOf('\n];'));
  const migrations = [...list.matchAll(/`([^`]+)`|'(ALTER [^']+)'/g)].map((m) => m[1] ?? m[2]!);
  expect(migrations).toHaveLength(3);
  const db = openDb(':memory:');
  migrations.slice(0, version).forEach((sql) => db.execSync(sql));
  db.execSync(`PRAGMA user_version = ${version}`);
  expect(createSqlRunStore(db).needsOnboarding()).toBe(false);
});
