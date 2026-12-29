import type { Analysis } from './analysis/analyze';
import type { ActivityStore, RunStore } from './ports';
import { analyzeRun } from './runAnalysis';
import type { RunData, RunEdit, RunSummary } from './types';

type Store = Pick<RunStore, 'loadRun'> & Pick<ActivityStore, 'nextUnanalyzed' | 'startAnalysis' | 'finishAnalysis' | 'saveAnalysis'>;

export type Activity = {
  /** With the distance and moving time as stored, so that they are the same as in the list. */
  run: RunSummary;
  /** Null without GPS points, and when the analysis failed. */
  analysis: Analysis | null;
  failed: boolean;
};

function tryAnalysis(data: RunData): Pick<Activity, 'analysis' | 'failed'> {
  try {
    return { analysis: analyzeRun(data), failed: false };
  } catch {
    return { analysis: null, failed: true };
  }
}

/** Analyses one finished run for its page. Null when the run does not exist; throws when it cannot be read. */
export function openActivity(store: Store, id: string): Activity | null {
  const data = store.loadRun(id);
  if (!data) return null;
  const { run } = data;
  const { analysis, failed } = tryAnalysis(data);
  if (analysis && (analysis.distanceM !== run.distanceM || analysis.movingS !== run.movingS)) {
    const { distanceM, movingS } = analysis;
    try {
      store.saveAnalysis(id, { distanceM, movingS });
      Object.assign(run, { distanceM, movingS });
    } catch {
      // Storage is full: the list keeps the old distance, and a dash for the moving time.
    }
  }
  return { run, analysis, failed };
}

/**
 * Changes the type, name, description, labels and gear. `made` are labels that the runner typed. With another type, everything is calculated again with the limits of that type; the
 * recorded points stay as they are. Throws when the run cannot be read or saved; nothing is changed then.
 */
export function editActivity(
  store: Pick<RunStore, 'loadRun'> & Pick<ActivityStore, 'editRun'>, activity: Activity, edit: RunEdit, now: number, made: readonly string[] = [],
): Activity {
  const { id, type } = activity.run;
  if (edit.type === type) {
    store.editRun(id, edit, null, now, made);
    return { ...activity, run: { ...activity.run, ...edit } };
  }
  const data = store.loadRun(id);
  if (!data) throw new Error('run_not_found');
  const run: RunSummary = { ...data.run, ...edit };
  const { analysis, failed } = tryAnalysis({ ...data, run });
  const figures = analysis ? { distanceM: analysis.distanceM, movingS: analysis.movingS }
    : failed ? { distanceM: run.distanceM, movingS: null } : null;
  store.editRun(id, edit, figures, now, made);
  return { run: { ...run, ...figures }, analysis, failed };
}

/**
 * Gives one run that was not analysed yet its analysed distance and moving time. Returns false when there is none left.
 * Throws when the storage fails.
 */
export function analyzeNext(store: Store): boolean {
  const id = store.nextUnanalyzed();
  if (id === null) return false;
  // First, so that a run on which the analysis makes the app crash is not tried again at every start.
  store.startAnalysis(id);
  const activity = openActivity(store, id);
  // Not finished, so it is tried again later.
  if (activity?.analysis && activity.run.movingS === null) throw new Error('analysis_not_saved');
  store.finishAnalysis(id);
  return true;
}
