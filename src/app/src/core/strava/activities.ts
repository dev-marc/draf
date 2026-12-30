import type { ActivityType } from '../activityType';
import { cleanGearName } from '../gear';
import { cleanDescription, cleanName } from '../runName';
import { parseCsv } from './csv';
import { StravaError } from './errors';

/** An activity as `activities.csv` describes it. */
export type StravaActivity = {
  /** The one that it gets in Draf. */
  id: string;
  startedAt: number;
  name: string | null;
  description: string | null;
  type: ActivityType;
  /** What Strava calls it. */
  kind: string;
  /** Strava has no type of its own for it, only a tag. */
  isOffroad: boolean;
  elapsedMs: number;
  distanceM: number;
  gear: { name: string; isBike: boolean } | null;
  /** Without those that only tell the type. */
  tags: string[];
  /** The route, as a name in the zip. */
  file: string | null;
  photos: string[];
};

export const STRAVA_ID = /^strava-/;
export const MAX_PHOTOS = 3;

/** Strava translates these names. Only Dutch is supported: see intent-047. */
const COLUMNS = {
  id: 'Activiteits-ID', date: 'Datum van activiteit', name: 'Naam activiteit', kind: 'Activiteitstype', description: 'Beschrijving van activiteit',
  elapsed: 'Verstreken tijd', distance: 'Afstand', gear: 'Uitrusting voor activiteit', file: 'Bestandsnaam',
} as const;
/** An older export may not have these. */
const OPTIONAL = { bike: 'Fiets', media: 'Media', tags: 'Tag' } as const;

const MONTHS = ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];

/** Of Strava, in lower case. */
const TYPES = new Map<string, ActivityType>(Object.entries({
  hardloopsessie: 'road', 'virtuele hardloopsessie': 'road',
  trailrun: 'trail', trailrunning: 'trail', trailloop: 'trail',
  wandeling: 'walking', hike: 'walking', wandeltocht: 'walking', hiken: 'walking',
  fietsrit: 'cycling', 'e-bike-rit': 'cycling', gravelrit: 'cycling', 'virtuele fietsrit': 'cycling', velomobiel: 'cycling', handfietsen: 'cycling',
  mountainbikerit: 'mountainbiking', 'e-mountainbikerit': 'mountainbiking',
  zwemmen: 'swimming',
} as const));

const OFFROAD = 'offroad';
/** These only tell the type, and also when Strava has a new name for it. Always in English. */
const TYPE_TAGS = new Map<string, ActivityType | null>([
  ['running', 'road'], ['riding', 'cycling'], ['e_riding', 'cycling'], ['walking', 'walking'], ['hiking', 'walking'], ['swimming', 'swimming'], [OFFROAD, null],
]);

const ROUTE = /^activities\/[\w-]+\.(gpx|tcx|fit)(\.gz)?$/i;
const PHOTO = /^media\/[\w-]+\.(jpe?g|png|webp|heic)$/i;

/** Such as "28 nov 2026, 13:00:53", in UTC. Null when it is something else. */
export function parseDate(text: string): number | null {
  const match = /^(\d{1,2}) ([a-z]{3})[a-z]*\.? (\d{4}),? (\d{1,2}):(\d{2}):(\d{2})$/i.exec(text.trim());
  if (!match) return null;
  const [, day, name, year, hour, minute, second] = match;
  const month = MONTHS.indexOf(name!.toLowerCase());
  const at = Date.UTC(Number(year), month, Number(day), Number(hour), Number(minute), Number(second));
  // 31 February would become a day in March.
  return month !== -1 && new Date(at).getUTCDate() === Number(day) && Number(hour) < 24 ? at : null;
}

const amount = (text: string | undefined): number => {
  const value = Number.parseFloat((text ?? '').replace(',', '.'));
  return Number.isFinite(value) && value > 0 ? value : 0;
};

const OFFROAD_TYPE: Partial<Record<ActivityType, ActivityType>> = { road: 'trail', cycling: 'mountainbiking' };

function typeOf(kind: string, tags: readonly string[]): Pick<StravaActivity, 'type' | 'isOffroad'> {
  const own = TYPES.get(kind.toLowerCase()) ?? tags.map((tag) => TYPE_TAGS.get(tag)).find((type) => type) ?? 'other';
  const offroad = tags.includes(OFFROAD) ? OFFROAD_TYPE[own] : undefined;
  return { type: offroad ?? own, isOffroad: offroad !== undefined };
}

/** `unreadable` is the number of rows that cannot be an activity. Throws a StravaError when it is not a Dutch export. */
export function readActivities(csv: string): { activities: StravaActivity[]; unreadable: number } {
  const [header = [], ...rows] = parseCsv(csv);
  if (Object.values(COLUMNS).some((name) => !header.includes(name))) throw new StravaError('language');
  const { id: idAt, date, name, kind: kindAt, description, elapsed, distance, gear, file } = Object.fromEntries(
    Object.entries(COLUMNS).map(([key, column]) => [key, header.indexOf(column)])) as Record<keyof typeof COLUMNS, number>;
  // Twice in the file: rounded in km, and later on in metres.
  const metres = header.lastIndexOf(COLUMNS.distance);
  const optional = (row: string[], column: string): string => row[header.indexOf(column)]?.trim() ?? '';

  const activities = new Map<string, StravaActivity>();
  let unreadable = 0;
  let hasDate = false;
  for (const row of rows) {
    const number = row[idAt]?.trim() ?? '';
    const startedAt = parseDate(row[date] ?? '');
    hasDate ||= startedAt !== null;
    if (!/^\d{1,20}$/.test(number) || startedAt === null) {
      unreadable++;
      continue;
    }
    const id = `strava-${number}`;
    const kind = row[kindAt]?.trim() ?? '';
    const tags = optional(row, OPTIONAL.tags).split('|').map((tag) => tag.trim()).filter(Boolean);
    const gearName = cleanGearName(row[gear] ?? '');
    const route = row[file]?.trim() ?? '';
    activities.set(id, {
      id, startedAt, kind, ...typeOf(kind, tags),
      name: cleanName(row[name] ?? ''),
      description: cleanDescription(row[description] ?? ''),
      elapsedMs: Math.round(amount(row[elapsed]) * 1000),
      distanceM: metres === distance ? amount(row[distance]) * 1000 : amount(row[metres]),
      gear: gearName === null ? null : { name: gearName, isBike: optional(row, OPTIONAL.bike) !== '' },
      tags: tags.filter((tag) => !TYPE_TAGS.has(tag)),
      file: route === '' ? null : route,
      photos: optional(row, OPTIONAL.media).split('|').filter((photo) => PHOTO.test(photo)).slice(0, MAX_PHOTOS),
    });
  }
  if (rows.length > 0 && !hasDate) throw new StravaError('language');
  return { activities: [...activities.values()], unreadable };
}

export const isRouteName = (name: string): boolean => ROUTE.test(name);
