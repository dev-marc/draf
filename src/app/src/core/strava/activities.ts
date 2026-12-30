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
  /** A trail run or mountain bike ride that Strava calls a run or ride. */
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

const RUN = 'hardloopsessie';
const RIDE = 'fietsrit';
/** Of Strava, in lower case. */
const TYPES = new Map<string, ActivityType>(Object.entries({
  [RUN]: 'road', 'virtuele hardloopsessie': 'road',
  trailrun: 'trail', trailrunning: 'trail', trailloop: 'trail',
  wandeling: 'walking', hike: 'walking', wandeltocht: 'walking', hiken: 'walking',
  [RIDE]: 'cycling', 'e-bike-rit': 'cycling', gravelrit: 'cycling', 'virtuele fietsrit': 'cycling', velomobiel: 'cycling', handfietsen: 'cycling',
  mountainbikerit: 'mountainbiking', 'e-mountainbikerit': 'mountainbiking',
  zwemmen: 'swimming',
} as const));

const OFFROAD = 'offroad';
/** These only tell the type. Always in English. */
const TYPE_TAGS = new Set(['running', 'riding', 'e_riding', OFFROAD]);

const ROUTE = /^activities\/[\w-]+\.(gpx|tcx|fit)(\.gz)?$/i;
const PHOTO = /^media\/[\w-]+\.(jpe?g|png|webp|heic)$/i;

/** Such as "5 nov 2026, 12:34:56", in UTC. Null when it is something else. */
export function parseDate(text: string): number | null {
  const match = /^(\d{1,2}) ([a-z]{3})[a-z]*\.? (\d{4}),? (\d{1,2}):(\d{2}):(\d{2})$/i.exec(text.trim());
  if (!match) return null;
  const [, day, name, year, hour, minute, second] = match;
  const month = MONTHS.indexOf(name!.toLowerCase());
  const at = Date.UTC(Number(year), month, Number(day), Number(hour), Number(minute), Number(second));
  // 31 February would become a day in March.
  return month !== -1 && new Date(at).getUTCDate() === Number(day) && Number(hour) < 24 ? at : null;
}

/** More than a year, or around the world. Beyond it, an export could not be restored. */
const MAX_ELAPSED_S = 366 * 86_400;
const MAX_DISTANCE_M = 40_000_000;

const amount = (text: string | undefined): number => {
  const value = Number.parseFloat((text ?? '').replace(',', '.'));
  return Number.isFinite(value) && value > 0 ? value : 0;
};

/** Only an ordinary run or ride: an e-bike ride stays cycling. */
const OFFROAD_TYPES = new Map<string, ActivityType>([[RUN, 'trail'], [RIDE, 'mountainbiking']]);

function typeOf(kind: string, tags: readonly string[]): Pick<StravaActivity, 'type' | 'isOffroad'> {
  const offroad = tags.includes(OFFROAD) ? OFFROAD_TYPES.get(kind.toLowerCase()) : undefined;
  return { type: offroad ?? TYPES.get(kind.toLowerCase()) ?? 'other', isOffroad: offroad !== undefined };
}

/** The word that people use for it in the name of a ride. */
const MOUNTAINBIKE = /\b(mtb|atb|mountain[ -]?bik)/i;

/**
 * Strava leaves out that an older ride was on a mountain bike. The name can tell it, and so can the bike: when more than half of everything on it
 * is mountain biking, the other rides on it are too.
 */
function recognizeMountainbiking(activities: StravaActivity[]): StravaActivity[] {
  const toOffroad = (activity: StravaActivity): StravaActivity => ({ ...activity, type: 'mountainbiking', isOffroad: true });
  const isRide = ({ kind, type }: StravaActivity) => type === 'cycling' && kind.toLowerCase() === RIDE;
  const named = activities.map((activity) => (isRide(activity) && MOUNTAINBIKE.test(activity.name ?? '') ? toOffroad(activity) : activity));
  const bikes = new Map<string, { all: number; offroad: number }>();
  for (const { gear, type } of named) {
    if (!gear?.isBike) continue;
    const { all, offroad } = bikes.get(gear.name) ?? { all: 0, offroad: 0 };
    bikes.set(gear.name, { all: all + 1, offroad: offroad + (type === 'mountainbiking' ? 1 : 0) });
  }
  return named.map((activity) => {
    const bike = activity.gear?.isBike ? bikes.get(activity.gear.name) : undefined;
    return bike && isRide(activity) && bike.offroad > bike.all / 2 ? toOffroad(activity) : activity;
  });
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
      elapsedMs: Math.round(Math.min(amount(row[elapsed]), MAX_ELAPSED_S) * 1000),
      distanceM: Math.min(metres === distance ? amount(row[distance]) * 1000 : amount(row[metres]), MAX_DISTANCE_M),
      gear: gearName === null ? null : { name: gearName, isBike: optional(row, OPTIONAL.bike) !== '' },
      tags: tags.filter((tag) => !TYPE_TAGS.has(tag)),
      file: route === '' ? null : route,
      photos: optional(row, OPTIONAL.media).split('|').filter((photo) => PHOTO.test(photo)).slice(0, MAX_PHOTOS),
    });
  }
  if (rows.length > 0 && !hasDate) throw new StravaError('language');
  return { activities: recognizeMountainbiking([...activities.values()]), unreadable };
}

export const isRouteName = (name: string): boolean => ROUTE.test(name);
