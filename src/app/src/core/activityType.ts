/** In the order of the screens. The values are stored, exported and shared: never change one. */
export const ACTIVITY_TYPES = ['road', 'trail', 'bootcamp', 'walking', 'cycling', 'mountainbiking', 'swimming', 'other'] as const;
export type ActivityType = (typeof ACTIVITY_TYPES)[number];

/** Of everything from before there were types, and the first choice on a new phone. */
export const FIRST_TYPE: ActivityType = 'road';

export type Rules = {
  /** Faster than this, GPS must be wrong. In metres per second. */
  maxSpeedMps: number;
  /** Slower than this counts as standing still. In metres per second. */
  minSpeedMps: number;
  /** The length of a split, in metres. */
  splitM: number;
  /** Whether it shows km/h instead of a pace. */
  usesSpeed: boolean;
  /** The distance of its pace, in metres: min/km or min/100 m. Draf always calculates and stores per kilometre. */
  paceM: 1000 | 100;
  /** The last word of the name from Draf. */
  word: string;
  /** For other apps. */
  gpx: string;
};

/** 36 km/h. */
const ON_FOOT = { maxSpeedMps: 10, minSpeedMps: 0.5, splitM: 1000, usesSpeed: false, paceM: 1000 } as const;
/** 100 km/h. */
const ON_WHEELS = { ...ON_FOOT, maxSpeedMps: 100 / 3.6, usesSpeed: true } as const;
/** 10 km/h, and slow enough for 6:40 per 100 m. */
const IN_WATER = { maxSpeedMps: 10 / 3.6, minSpeedMps: 0.25, splitM: 500, usesSpeed: false, paceM: 100 } as const;

const RULES: Record<ActivityType, Rules> = {
  road: { ...ON_FOOT, word: 'Run', gpx: 'running' },
  trail: { ...ON_FOOT, word: 'Run', gpx: 'trail_running' },
  bootcamp: { ...ON_FOOT, word: 'Bootcamp', gpx: 'running' },
  walking: { ...ON_FOOT, word: 'Walk', gpx: 'walking' },
  cycling: { ...ON_WHEELS, word: 'Ride', gpx: 'cycling' },
  mountainbiking: { ...ON_WHEELS, word: 'Ride', gpx: 'mountain_biking' },
  swimming: { ...IN_WATER, word: 'Swim', gpx: 'open_water_swimming' },
  /** Anything else, such as skating. The high limit keeps fast activities, but filters GPS errors less well in slow ones. */
  other: { ...ON_WHEELS, word: 'Activity', gpx: 'other' },
};

export const rulesOf = (type: ActivityType): Rules => RULES[type];

export const isActivityType = (value: unknown): value is ActivityType =>
  (ACTIVITY_TYPES as readonly unknown[]).includes(value);

/** From a file: one without a type is older, and one with an unknown type is newer than this version. */
export const readActivityType = (value: unknown): ActivityType => (isActivityType(value) ? value : FIRST_TYPE);

/** In km/h. Null without a pace; anyone can make a link with a pace of 0. */
export const speedOf = (paceSPerKm: number | null): number | null =>
  paceSPerKm !== null && paceSPerKm > 0 ? 3600 / paceSPerKm : null;
