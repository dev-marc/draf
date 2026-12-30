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

it('starts with the first style of an image, keeps the last choice, and does not trust a style that it does not know', () => {
  const db = openDb(':memory:');
  const store = createSqlRunStore(db);
  expect(store.imageStyle()).toBe('map');
  // Phones have these numbers, so they never change.
  for (const [style, number] of [['echo', 4], ['poster', 2], ['photo', 5], ['map', 1]] as const) {
    store.setImageStyle(style);
    expect(db.getAllSync("SELECT value FROM settings WHERE name = 'image_style'", [])).toEqual([{ value: number }]);
    expect(createSqlRunStore(db).imageStyle()).toBe(style);
  }
  // 3 was the race number of version 1.4.1, which is gone.
  for (const value of [3, 99]) {
    store.setImageStyle('echo');
    db.runSync("UPDATE settings SET value = ? WHERE name = 'image_style'", [value]);
    expect(createSqlRunStore(db).imageStyle()).toBe('map');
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
