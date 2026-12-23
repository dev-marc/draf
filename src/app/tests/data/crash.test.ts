import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { createController } from '../../src/core/controller';
import { createSqlRunStore } from '../../src/data/sqlRunStore';
import { FakeSource } from '../support/fakes';
import { newRun, T0 } from '../support/fixtures';
import { openDb } from '../support/nodeSqlite';

const recorder = fileURLToPath(new URL('../support/crash-recorder.mjs', import.meta.url));
let folder: string;
beforeEach(() => { folder = mkdtempSync(join(tmpdir(), 'draf-crash-')); });
afterEach(() => rmSync(folder, { recursive: true, force: true }));

/** Records in another process and kills that process, and only that one, once it reported `count` fixes. */
function recordAndKill(path: string, count: number) {
  return new Promise<{ acked: string[]; signal: string | null }>((resolve, reject) => {
    const child = spawn(process.execPath, ['--no-warnings', recorder, path], { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    let errors = '';
    child.stderr.on('data', (d) => { errors += d; });
    child.stdout.on('data', (d) => {
      out += d;
      if (!child.killed && out.split('\n').length > count) child.kill('SIGKILL');
    });
    child.on('error', reject);
    child.on('close', (_, signal) => {
      // Only complete lines: the last one may be cut off.
      const acked = out.split('\n').slice(0, -1);
      if (acked.length < count) reject(new Error(`recorder ended after ${acked.length} fixes: ${errors}`));
      else resolve({ acked, signal });
    });
  });
}

it('keeps every reported fix when the process is killed while recording, and recovers as paused', async () => {
  const path = join(folder, 'runs.db');
  const { acked, signal } = await recordAndKill(path, 300);
  expect(signal).toBe('SIGKILL');

  const db = openDb(path);
  try {
    const store = createSqlRunStore(db);
    const found = store.loadUnfinished()!;
    expect(found.run.status).toBe('recording');
    const stored = found.segments.flatMap((s) => s.fixes.map((f) => `${s.seq}:${f.t}`));
    const present = new Set(stored);
    expect(acked.filter((a) => !present.has(a))).toEqual([]);
    // At most the one fix whose insert had returned but was not reported yet.
    expect(stored.length - acked.length).toBeLessThanOrEqual(1);
    expect(found.segments).toHaveLength(2);

    const source = new FakeSource();
    const controller = createController({ store, source, now: () => T0 + 9_999_999, newRun: () => newRun() });
    await controller.recover();
    const lastT = found.segments[1]!.fixes.at(-1)!.t;
    expect(controller.view().state).toMatchObject({ phase: 'paused', interruptedAt: lastT, pointCount: stored.length });
    expect(store.loadUnfinished()).toMatchObject({ run: { status: 'paused' }, segments: [{}, { endedAt: lastT }] });
    expect(source.active).toBe(false);

    await controller.stop();
    expect(store.listFinished()).toHaveLength(1);
  } finally {
    db.close();
  }
}, 30_000);
