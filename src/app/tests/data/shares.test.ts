import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { analyzeRun } from '../../src/core/runAnalysis';
import { createSharer } from '../../src/core/sharing/sharer';
import { FIRST_CHOICES } from '../../src/core/sharing/choices';
import type { ShareCrypto, ShareServer } from '../../src/core/ports';
import { createSqlRunStore } from '../../src/data/sqlRunStore';
import { fixAt, newRun, T0 } from '../support/fixtures';
import { openDb, type TestDb } from '../support/nodeSqlite';

const DAY = 86_400_000;

/** Keeps what was uploaded, like the real one. `offline` also loses the answer of a request that did arrive. */
class FakeServer implements ShareServer {
  online = new Map<string, { code: string; content: string }>();
  calls: string[] = [];
  mode: 'ok' | 'offline' | 'answerLost' = 'ok';
  hold: Promise<void> | null = null;

  upload = async (id: string, code: string, content: string) => {
    this.calls.push('upload');
    await this.hold;
    if (this.mode === 'offline') throw new Error('offline');
    this.online.set(id, { code, content });
    if (this.mode === 'answerLost') throw new Error('timeout');
  };
  remove = async (id: string, code: string) => {
    this.calls.push('remove');
    if (this.mode !== 'ok') throw new Error('offline');
    const share = this.online.get(id);
    if (!share) return 'missing' as const;
    if (share.code !== code) throw new Error('remove_403');
    this.online.delete(id);
    return 'removed' as const;
  };
}

let db: TestDb;
let store: ReturnType<typeof createSqlRunStore>;
let server: FakeServer;
let clock: number;
let made: number;
const crypto: ShareCrypto = {
  id: () => `id-${++made}`, deleteCode: () => `code-${made}`, random: () => (++made % 10) / 10,
  encrypt: async (content) => ({ key: 'key', content }),
};
const process = () => createSharer({ store, server, crypto, now: () => clock });
let sharer: ReturnType<typeof process>;

beforeEach(() => {
  db = openDb(':memory:');
  store = createSqlRunStore(db);
  clock = T0 + DAY;
  made = 0;
  server = new FakeServer();
  sharer = process();
  addRun('run-1');
});
afterEach(() => db.close());

function addRun(id: string) {
  store.createRun(newRun({ id }));
  for (let i = 0; i <= 1000; i++) store.appendFix(id, 0, fixAt(i * 1000, i * 3));
  store.finish(id, T0 + 1_000_000, { elapsedMs: 1_000_000, distanceM: 3000, pointCount: 1001 });
}
const share = (id = 'run-1', trimM: number | null = 400) => {
  const data = store.loadRun(id)!;
  return sharer.share(data.run, analyzeRun(data)!, trimM, { ...FIRST_CHOICES, map: true });
};
const active = (id = 'run-1') => store.activeShare(id, clock);
const rows = () => db.getAllSync<{ id: string; status: string; secret: string }>('SELECT id, status, secret FROM shares', []);
const route = () => JSON.parse([...server.online.values()].at(-1)!.content).route as [number, number][][];

describe('sharing', () => {
  it('shows a link for seven days, and only for that run', async () => {
    addRun('run-2');
    await share();
    expect(active()).toMatchObject({ key: 'key', expiresAt: clock + 7 * DAY });
    expect([store.sharedRuns(clock), active('run-2')]).toEqual([['run-1'], null]);
    clock += 7 * DAY;
    expect([active(), store.sharedRuns(clock)]).toEqual([null, []]);
  });

  it('never makes a second link while there is one', async () => {
    await Promise.all([share(), share()]);
    await share();
    expect(server.online.size).toBe(1);
  });

  it('cuts the same part again after removing the link, unlike for another run', async () => {
    addRun('run-2');
    await share();
    const first = route()[0]![0];
    await sharer.remove('run-1');
    await share();
    expect(route()[0]![0]).toEqual(first);
    await share('run-2');
    expect(route()[0]![0]).not.toEqual(first);
  });

  it('uploads the whole route only when trimming is off', async () => {
    await share('run-1', null);
    expect(route()[0]![0]).toEqual([-45, -30]);
  });

  it('remembers that sharing failed until the next try', async () => {
    server.mode = 'offline';
    await expect(share()).rejects.toThrow();
    expect([sharer.hasFailed('run-1'), sharer.hasFailed('run-2')]).toEqual([true, false]);
    server.mode = 'ok';
    await share();
    expect(sharer.hasFailed('run-1')).toBe(false);
  });

  it('tells the screens about every change', async () => {
    const seen: boolean[] = [];
    const stop = sharer.subscribe(() => seen.push(sharer.isSharing('run-1')));
    await share();
    stop();
    await sharer.remove('run-1');
    expect(seen).toEqual([true, false]);
  });
});

describe('when sharing fails', () => {
  it('leaves nothing behind without a connection, and can try again', async () => {
    server.mode = 'offline';
    await expect(share()).rejects.toThrow('offline');
    expect(active()).toBeNull();
    server.mode = 'ok';
    await share();
    expect(active()).not.toBeNull();
    clock += 11 * 60_000;
    await sharer.cleanUp();
    expect(rows().map((row) => row.status)).toEqual(['active']);
  });

  it('removes a run that did arrive while its answer was lost', async () => {
    server.mode = 'answerLost';
    await expect(share()).rejects.toThrow('timeout');
    await sharer.cleanUp();
    expect([server.online.size, active()]).toEqual([1, null]);
    server.mode = 'ok';
    await share();
    await sharer.cleanUp();
    expect([...server.online.keys()]).toEqual([active()!.id]);
  });

  it('also removes a run that arrives late', async () => {
    server.mode = 'offline';
    await expect(share()).rejects.toThrow();
    const { id } = rows()[0]!;
    server.mode = 'ok';
    await sharer.cleanUp();
    expect(rows()).toHaveLength(1); // The server does not know it, but it can still arrive.
    server.online.set(id, { code: store.retiredShares()[0]!.deleteCode, content: '' });
    await sharer.cleanUp();
    expect([server.online.size, rows()]).toEqual([0, []]);
  });

  it('removes an upload that was cut off because the app was closed', async () => {
    server.hold = new Promise(() => {});
    void share();
    await expect.poll(rows).toHaveLength(1);
    const { id } = rows()[0]!;
    server.online.set(id, { code: 'code-3', content: '' });
    db.runSync("UPDATE shares SET delete_code = 'code-3'", []);
    sharer = process();
    sharer.start();
    await sharer.cleanUp();
    expect([server.online.size, rows()]).toEqual([0, []]);
  });
});

describe('removing', () => {
  it('removes the run from the server and forgets the link', async () => {
    await share();
    await sharer.remove('run-1');
    expect([server.online.size, active(), rows()]).toEqual([0, null, []]);
  });

  it('keeps showing the link when the server cannot be reached', async () => {
    await share();
    server.mode = 'offline';
    await expect(sharer.remove('run-1')).rejects.toThrow('offline');
    expect(active()).not.toBeNull();
    server.mode = 'ok';
    await sharer.remove('run-1');
    expect(active()).toBeNull();
  });

  it('removes the link of a deleted activity as soon as there is a connection', async () => {
    await share();
    server.mode = 'offline';
    store.deleteRun('run-1');
    await sharer.cleanUp();
    expect([server.online.size, store.sharedRuns(clock)]).toEqual([1, []]);
    expect(rows()).toMatchObject([{ status: 'retired', secret: '' }]);
    server.mode = 'ok';
    sharer = process();
    sharer.start();
    await sharer.cleanUp();
    expect([server.online.size, rows()]).toEqual([0, []]);
    expect(db.getAllSync('SELECT * FROM trim_extras', [])).toEqual([]);
  });

  it('removes the link of an activity that was deleted during the upload', async () => {
    let arrive = () => {};
    server.hold = new Promise((resolve) => { arrive = resolve; });
    const sharing = share();
    await expect.poll(rows).toHaveLength(1);
    store.deleteRun('run-1');
    await sharer.cleanUp();
    arrive();
    await sharing;
    await sharer.cleanUp();
    expect([server.online.size, rows()]).toEqual([0, []]);
  });

  it('does not contact the server when there is nothing to remove', async () => {
    sharer.start();
    sharer.refresh();
    await sharer.cleanUp();
    expect(server.calls).toEqual([]);
  });
});

it('forgets a link a month after it expired', async () => {
  await share();
  clock += 30 * DAY;
  sharer.start();
  expect(rows()).toHaveLength(1);
  clock += 8 * DAY;
  sharer.start();
  expect(rows()).toEqual([]);
});

it('does not delete the activity when its link cannot be retired', async () => {
  await share();
  db.execSync("CREATE TRIGGER full BEFORE UPDATE ON shares BEGIN SELECT RAISE(ABORT, 'disk full'); END");
  expect(() => store.deleteRun('run-1')).toThrow('disk full');
  expect(store.loadRun('run-1')!.segments[0]!.fixes).toHaveLength(1001);
  expect(active()).not.toBeNull();
});
