import type { LocationSource, RunStore, Totals } from '../../src/core/ports';
import type { Fix, RunData } from '../../src/core/types';

type StoreMethod = 'createRun' | 'appendFix' | 'pause' | 'resume' | 'finish';

/** In-memory RunStore that keeps the contract, writes to a journal and can be told to fail. */
export class FakeStore implements RunStore {
  runs = new Map<string, RunData>();
  failing = new Set<StoreMethod>();
  readonly journal: string[];
  // No parameter properties: Node runs this file with type stripping in the crash test.
  constructor(journal: string[] = []) { this.journal = journal; }

  private write(name: StoreMethod, fn: () => void) {
    this.journal.push(`store.${name}${this.failing.has(name) ? '!' : ''}`);
    if (this.failing.has(name)) throw new Error('database or disk is full');
    fn();
  }
  private get(id: string) {
    const data = this.runs.get(id);
    if (!data) throw new Error(`unknown run ${id}`);
    return data;
  }
  private closeLast(data: RunData, at: number) {
    const last = data.segments[data.segments.length - 1];
    if (last && last.endedAt === null) last.endedAt = at;
  }

  createRun: RunStore['createRun'] = (run) => this.write('createRun', () => {
    if (this.runs.has(run.id)) throw new Error('duplicate run');
    this.runs.set(run.id, {
      run: { ...run, status: 'recording', endedAt: null, elapsedMs: 0, distanceM: 0, movingS: null, pointCount: 0, name: null, description: null, labels: [] },
      segments: [{ seq: 0, startedAt: run.startedAt, endedAt: null, fixes: [] }],
    });
  });
  appendFix: RunStore['appendFix'] = (id, segment, fix) => this.write('appendFix', () => {
    const target = this.get(id).segments.find((s) => s.seq === segment);
    if (!target) throw new Error(`unknown segment ${segment}`);
    if (!target.fixes.some((f) => f.t === fix.t)) target.fixes.push({ ...fix });
  });
  pause: RunStore['pause'] = (id, at) => this.write('pause', () => {
    const data = this.get(id);
    data.run.status = 'paused';
    this.closeLast(data, at);
  });
  resume: RunStore['resume'] = (id, segment, at) => this.write('resume', () => {
    const data = this.get(id);
    if (data.segments.some((s) => s.seq === segment)) throw new Error('duplicate segment');
    data.run.status = 'recording';
    data.segments.push({ seq: segment, startedAt: at, endedAt: null, fixes: [] });
  });
  finish: RunStore['finish'] = (id, at, totals) => this.write('finish', () => {
    const data = this.get(id);
    this.closeLast(data, at);
    Object.assign(data.run, totals, { status: 'finished', endedAt: at });
  });
  loadUnfinished = () => structuredClone([...this.runs.values()].find((d) => d.run.status !== 'finished') ?? null);
  listFinished = () => [...this.runs.values()].map((d) => ({ ...d.run }))
    .filter((r) => r.status === 'finished').sort((a, b) => b.startedAt - a.startedAt);
  loadRun = (id: string) => structuredClone(this.runs.get(id) ?? null);

  /** Stored fix times per segment. */
  times(id = 'run-1') {
    return this.get(id).segments.map((s) => s.fixes.map((f) => f.t));
  }
}

type SourceMethod = 'search' | 'start' | 'pause' | 'resume' | 'stop';

/**
 * Behaves like a GPS source: fixes only flow after start(), while the watcher is on. Each command
 * takes effect a little later, as native calls do, so overlapping commands show up as a wrong end state.
 */
export class FakeSource implements LocationSource {
  session = false;
  active = false;
  /** What the notification says, or null without a session. */
  shows: 'recording' | 'paused' | null = null;
  /** The totals in the notification, and all totals that show() got. */
  totals: Totals | null = null;
  shown: Totals[] = [];
  failing = new Set<SourceMethod>();
  private onFix: ((f: Fix) => void) | null = null;
  private onError: ((code: string) => void) | null = null;
  readonly journal: string[];
  private readonly delays: Partial<Record<SourceMethod, number>>;
  constructor(journal: string[] = [], delays: Partial<Record<SourceMethod, number>> = {}) {
    this.journal = journal;
    this.delays = delays;
  }

  private async command(name: SourceMethod, effect: () => void) {
    this.journal.push(`source.${name}${this.failing.has(name) ? '!' : ''}`);
    await new Promise((r) => setTimeout(r, this.delays[name] ?? 0));
    if (this.failing.has(name)) {
      // The worst case: the session and GPS are already on when the command fails.
      if (name === 'start' || name === 'resume') this.turnOn();
      throw new Error(`${name} failed`);
    }
    effect();
  }
  private turnOn() {
    this.session = this.active = true;
    this.shows = 'recording';
  }
  search: LocationSource['search'] = (onFix, onError) => {
    this.onFix = onFix;
    this.onError = onError;
    return this.command('search', () => { this.active = true; });
  };
  start: LocationSource['start'] = (onFix, onError, totals) => {
    this.totals = totals;
    this.onFix = onFix;
    this.onError = onError;
    return this.command('start', () => this.turnOn());
  };
  pause = (totals: Totals) => this.command('pause', () => {
    this.totals = totals;
    this.active = false;
    this.shows = 'paused'; // also starts the service when it was off
  });
  resume = (totals: Totals) => this.command('resume', () => {
    this.totals = totals;
    if (this.session) this.turnOn();
  });
  show = (totals: Totals) => {
    this.totals = totals;
    this.shown.push(totals);
  };
  stop = () => this.command('stop', () => {
    this.session = this.active = false;
    this.shows = null;
  });
  reviveIfNeeded = () => { this.journal.push('source.revive'); };

  /** Delivers a fix only if the watcher is on. */
  emit(fix: Fix) { if (this.active) this.onFix?.(fix); }
  /** Delivers a fix that was already under way, whatever the watcher's state. */
  emitLate(fix: Fix) { this.onFix?.(fix); }
  error(code = 'watch_failed') { this.onError?.(code); }
}
