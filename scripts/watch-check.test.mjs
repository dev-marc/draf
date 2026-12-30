// Run: node --test scripts/watch-check.test.mjs. This runs in security-scan-packages.yml, for every pull request.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { judge, readRuns } from './watch-check.mjs';

const T0 = 1_798_031_101_000;
const times = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => T0 + (from + i) * 1000);
const segment = (all, end) => ({ startedAt: T0, endedAt: T0 + end * 1000, times: all });

test('a position every second is good, also when finding GPS took a while', () => {
  const result = judge([segment(times(30, 1830), 1830)]);
  assert.deepEqual([result.ok, result.coverage, result.gapS, result.firstFixS], [true, 1, 1, 30]);
});

test('a gap is found inside, at the end, and when there is no position at all', () => {
  assert.equal(judge([segment([...times(1, 900), ...times(911, 1800)], 1800)]).gapS, 11);
  assert.equal(judge([segment([...times(1, 900), ...times(911, 1800)], 1800)]).ok, false);
  assert.equal(judge([segment(times(1, 1789), 1800)]).gapS, 11);
  assert.equal(judge([segment(times(1, 1800), 1800), segment([], 60)]).ok, false);
});

test('a position every two seconds is not good, and double ones do not hide that', () => {
  const half = times(1, 1800).filter((_, i) => i % 2 === 0);
  assert.equal(judge([segment(half, 1800)]).ok, false);
  assert.equal(judge([segment(half.flatMap((t) => [t, t + 100]), 1800)]).ok, false);
});

test('a pause is not a gap', () => {
  const second = { startedAt: T0 + 5000_000, endedAt: T0 + 5900_000, times: times(5001, 5900) };
  const result = judge([segment(times(1, 900), 900), second]);
  // It can also be a crash, so the time between the parts must be shown.
  assert.deepEqual([result.ok, result.parts, result.betweenS], [true, 2, 4100]);
});

test('reads the tables of the watch app', () => {
  const folder = mkdtempSync(join(tmpdir(), 'draf-watch-'));
  try {
    const db = new DatabaseSync(join(folder, 'draf.db'));
    db.exec(`CREATE TABLE runs(id TEXT, status TEXT, type TEXT, started_at INTEGER, elapsed_ms INTEGER, distance_m REAL);
      CREATE TABLE segments(run_id TEXT, seq INTEGER, started_at INTEGER, ended_at INTEGER);
      CREATE TABLE fixes(run_id TEXT, segment INTEGER, t INTEGER);
      INSERT INTO runs VALUES ('a', 'finished', 'road', ${T0}, 60000, 200.5);
      INSERT INTO segments VALUES ('a', 0, ${T0}, ${T0 + 60_000});`);
    const insert = db.prepare("INSERT INTO fixes VALUES ('a', 0, ?)");
    for (const t of times(1, 60)) insert.run(t);
    db.close();
    const [run] = readRuns(join(folder, 'draf.db'));
    assert.deepEqual([run.type, run.distanceM, run.points, run.ok], ['road', 200.5, 60, true]);
  } finally {
    rmSync(folder, { recursive: true });
  }
});
