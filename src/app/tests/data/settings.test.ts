import { expect, it } from 'vitest';
import { createSqlRunStore } from '../../src/data/sqlRunStore';
import { openDb } from '../support/nodeSqlite';

it('has no language until the runner chooses one, and keeps the last choice', () => {
  const db = openDb(':memory:');
  const store = createSqlRunStore(db);
  expect(store.language()).toBeNull();
  for (const language of ['nl', 'en', 'nl'] as const) {
    store.setLanguage(language);
    expect(createSqlRunStore(db).language()).toBe(language);
  }
});

it('protects exports until the runner turns that off, and keeps that choice', () => {
  const db = openDb(':memory:');
  const store = createSqlRunStore(db);
  expect(store.protectsExport()).toBe(true);
  for (const on of [false, true]) {
    store.setProtectsExport(on);
    expect(createSqlRunStore(db).protectsExport()).toBe(on);
  }
});

it('divides the statistics by month until the runner chooses weeks, and keeps the last choice', () => {
  const db = openDb(':memory:');
  const store = createSqlRunStore(db);
  expect(store.statisticsUnit()).toBe('month');
  for (const unit of ['week', 'month'] as const) {
    store.setStatisticsUnit(unit);
    expect(createSqlRunStore(db).statisticsUnit()).toBe(unit);
  }
});
