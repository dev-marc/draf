import type { ActivityType } from '../activityType';
import type { Gear, GearInfo } from '../gear';
import { labelKey, readLabels } from '../labels';
import type { RunSummary } from '../types';
import { STRAVA_ID, type StravaActivity } from './activities';

/** What the preview shows, and what the runner turned off in it, by key. */
export type Choices = { types: ReadonlySet<string>; gear: ReadonlySet<string>; labels: ReadonlySet<string> };
export const EVERYTHING: Choices = { types: new Set(), gear: new Set(), labels: new Set() };

export type TypeRow = { key: string; kind: string; isOffroad: boolean; type: ActivityType; count: number };
/** `gear` is on the phone, or will be made. */
export type GearRow = { key: string; gear: Gear; isNew: boolean; count: number };
export type LabelRow = { key: string; label: string; isNew: boolean; count: number };

export type Found = {
  /** Those that can be added. */
  activities: StravaActivity[];
  /** Imported before. */
  before: number;
  /** Also recorded with Draf. */
  same: number;
  unreadable: number;
  /** By the name in the file. */
  gear: Map<string, { gear: Gear; isNew: boolean }>;
  /** By the tag in the file. */
  labels: Map<string, { label: string; isNew: boolean }>;
};

export type Phone = {
  runs: readonly RunSummary[];
  gear: readonly GearInfo[];
  labels: readonly string[];
  /** The label for a tag of Strava: one that exists, or a new one. Null when nothing is left of it. */
  labelOf: (tag: string) => string | null;
  newId: () => string;
  now: number;
};

const typeKey = ({ kind, isOffroad }: StravaActivity): string => `${kind}${isOffroad ? '|offroad' : ''}`;

/** More than half of the shorter one falls in the other. */
function isSame({ startedAt, elapsedMs }: StravaActivity, run: RunSummary): boolean {
  const end = run.endedAt ?? run.startedAt + run.elapsedMs;
  const shared = Math.min(startedAt + elapsedMs, end) - Math.max(startedAt, run.startedAt);
  return shared > 0 && shared > Math.min(elapsedMs, end - run.startedAt) / 2;
}

function gearFor(name: string, activities: readonly StravaActivity[], { gear, newId, now }: Phone): { gear: Gear; isNew: boolean } {
  const known = gear.find((one) => one.name === name);
  if (known) {
    const { count: _, distanceM: _d, ...own } = known;
    return { gear: own, isNew: false };
  }
  const uses = activities.filter((activity) => activity.gear?.name === name);
  const isBike = uses.some((activity) => activity.gear!.isBike);
  const offroad = uses.filter(({ type }) => type === 'mountainbiking').length;
  const kind = !isBike ? 'shoes' : offroad > uses.length / 2 ? 'mountainbike' : 'bike';
  return { gear: { id: newId(), kind, name, startKm: 0, isHidden: false, changedAt: now }, isNew: true };
}

/** Compares the file with the phone. Changes nothing. */
export function compare({ activities, unreadable }: { activities: StravaActivity[]; unreadable: number }, phone: Phone): Found {
  const imported = new Set(phone.runs.map(({ id }) => id));
  const recorded = phone.runs.filter(({ id }) => !STRAVA_ID.test(id));
  const missing = activities.filter(({ id }) => !imported.has(id));
  const added = missing.filter((activity) => !recorded.some((run) => isSame(activity, run)));
  const names = new Set(added.flatMap(({ gear }) => (gear ? [gear.name] : [])));
  const tags = new Set(added.flatMap((activity) => activity.tags));
  const existing = new Set(phone.labels.map(labelKey));
  const labels: Found['labels'] = new Map();
  for (const tag of tags) {
    const label = phone.labelOf(tag);
    if (label !== null) labels.set(tag, { label, isNew: !existing.has(labelKey(label)) });
  }
  return {
    activities: added, before: activities.length - missing.length, same: missing.length - added.length, unreadable,
    gear: new Map([...names].map((name) => [name, gearFor(name, activities, phone)])), labels,
  };
}

/** What will be imported of one activity, besides its route and photos. */
export type Chosen = { activity: StravaActivity; gear: Gear | null; labels: string[] };

export function choose(found: Found, off: Choices): Chosen[] {
  return found.activities.filter((activity) => !off.types.has(typeKey(activity))).map((activity) => ({
    activity,
    gear: activity.gear && !off.gear.has(activity.gear.name) ? found.gear.get(activity.gear.name)!.gear : null,
    labels: readLabels(activity.tags.flatMap((tag) => found.labels.get(tag)?.label ?? []).filter((label) => !off.labels.has(labelKey(label)))),
  }));
}

function counted<T>(items: readonly T[], keysOf: (item: T) => Iterable<string>): Map<string, number> {
  const counts = new Map<string, number>();
  for (const item of items) for (const key of keysOf(item)) counts.set(key, (counts.get(key) ?? 0) + 1);
  return counts;
}

/** The three lists, with the most used first. The types always, and gear and labels only of the chosen types. */
export function rowsOf(found: Found, off: Choices): { types: TypeRow[]; gear: GearRow[]; labels: LabelRow[] } {
  const chosen = found.activities.filter((activity) => !off.types.has(typeKey(activity)));
  const most = <T extends { count: number }>(rows: T[]): T[] => rows.sort((a, b) => b.count - a.count);
  const labelsOf = ({ tags }: StravaActivity) => new Set(tags.flatMap((tag) => found.labels.get(tag)?.label ?? []).map(labelKey));
  const byKey = new Map([...found.labels.values()].map((row) => [labelKey(row.label), row]));
  return {
    types: most([...counted(found.activities, (activity) => [typeKey(activity)])].map(([key, count]) => {
      const { kind, isOffroad, type } = found.activities.find((activity) => typeKey(activity) === key)!;
      return { key, kind, isOffroad, type, count };
    })),
    gear: most([...counted(chosen, ({ gear }) => (gear ? [gear.name] : []))].map(([key, count]) => ({ key, ...found.gear.get(key)!, count }))),
    labels: most([...counted(chosen, labelsOf)].map(([key, count]) => ({ key, ...byKey.get(key)!, count }))),
  };
}

/** How much a route takes in the storage, per byte in the zip, by format. Measured with a real export, and rounded up. */
const ROUTE_FACTORS: readonly [RegExp, number][] = [[/\.tcx\.gz$/i, 6.5], [/\.gpx\.gz$/i, 10.5], [/\.fit\.gz$/i, 7.5], [/\.fit$/i, 6], [/./, 1]];
/** Of a photo after making it smaller. */
const MAX_PHOTO = 700_000;

/** In bytes. `sizeOf` gives the size in the zip. */
export const spaceFor = (chosen: readonly Chosen[], sizeOf: (name: string) => number): number =>
  chosen.reduce((sum, { activity: { file, photos } }) => {
    const route = file === null ? 0 : sizeOf(file) * ROUTE_FACTORS.find(([format]) => format.test(file))![1];
    return sum + route + photos.reduce((total, photo) => total + Math.min(sizeOf(photo), MAX_PHOTO), 0);
  }, 0);
