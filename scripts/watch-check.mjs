// Judges the recordings of the watch app: whether GPS and the processor kept going with the wrist down.
// Run: node scripts/watch-check.mjs <folder with draf.db and draf.db-wal>. See docker/android-build/README.md.
// It never shows where somebody was. The database itself does have the positions: delete it afterwards.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

/** From intent 048: at least 98% of one position per second, and never more than 10 seconds without one. */
export const LIMITS = { coverage: 0.98, gapS: 10 };

/** `segments` have a start, an end and the times of their positions, in milliseconds. */
export function judge(segments) {
  let [seconds, covered, gapS, points] = [0, 0, 0, 0];
  for (const { startedAt, endedAt, times } of segments) {
    if (times.length === 0) {
      gapS = Math.max(gapS, (endedAt - startedAt) / 1000);
      seconds += (endedAt - startedAt) / 1000;
      continue;
    }
    // Finding GPS takes a while after Start. That is not a gap, but a long wait is worth knowing.
    const from = times[0];
    const to = Math.max(endedAt, times.at(-1));
    seconds += (to - from) / 1000;
    points += times.length;
    // Seconds with a position, so that extra positions do not hide a gap.
    covered += new Set(times.map((t) => Math.round((t - from) / 1000))).size - 1;
    const all = [...times, to];
    for (let i = 1; i < all.length; i++) gapS = Math.max(gapS, (all[i] - all[i - 1]) / 1000);
  }
  // A pause, or the time after Android closed Draf. The database cannot tell which.
  let betweenS = 0;
  for (let i = 1; i < segments.length; i++) betweenS += Math.max(0, segments[i].startedAt - segments[i - 1].endedAt) / 1000;
  const coverage = seconds > 0 ? Math.min(1, covered / seconds) : 0;
  return { seconds, points, parts: segments.length, betweenS, coverage, gapS, firstFixS: segments[0]?.times.length ? (segments[0].times[0] - segments[0].startedAt) / 1000 : null, ok: coverage >= LIMITS.coverage && gapS <= LIMITS.gapS };
}

export function readRuns(file) {
  // Not read-only: SQLite first has to add the positions that are still in draf.db-wal.
  const db = new DatabaseSync(file);
  try {
    return db.prepare('SELECT id, type, status, distance_m, elapsed_ms FROM runs ORDER BY started_at').all().map((run) => ({
      type: run.type, status: run.status, distanceM: run.distance_m, elapsedMs: run.elapsed_ms,
      ...judge(db.prepare('SELECT seq, started_at, ended_at FROM segments WHERE run_id = ? ORDER BY seq').all(run.id).map((segment) => {
        const times = db.prepare('SELECT t FROM fixes WHERE run_id = ? AND segment = ? ORDER BY t').all(run.id, segment.seq).map(({ t }) => t);
        return { startedAt: segment.started_at, endedAt: segment.ended_at ?? times.at(-1) ?? segment.started_at, times };
      })),
    }));
  } finally {
    db.close();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const file = join(process.argv[2] ?? '.', 'draf.db');
  if (!existsSync(file)) {
    console.error(`There is no ${file}.`);
    process.exit(1);
  }
  const runs = readRuns(file);
  if (runs.length === 0) console.log('There are no recordings.');
  runs.forEach((run, i) => {
    console.log(`${i + 1}. ${run.type}, ${run.status}: ${(run.distanceM / 1000).toFixed(2)} km in ${(run.elapsedMs / 60000).toFixed(1)} min, ${run.points} positions`);
    console.log(`   ${run.ok ? 'GOOD' : 'NOT GOOD'}: ${(run.coverage * 100).toFixed(1)}% of the seconds have a position (at least 98%), longest gap ${run.gapS.toFixed(0)} s (at most 10)`);
    if (run.parts > 1) console.log(`   LOOK: ${run.parts} parts, with ${(run.betweenS / 60).toFixed(1)} min between them. Not good if you did not pause then: Draf was closed`);
    if (run.status !== 'finished') console.log('   LOOK: not finished, so without a distance and time');
    if (run.seconds < 1800) console.log('   LOOK: shorter than the 30 minutes that the test run needs');
    if (run.firstFixS !== null) console.log(`   First position ${run.firstFixS.toFixed(0)} s after Start`);
  });
}
