/** In the order of the screens. The values are stored, exported and shared: never change one. */
export const ACTIVITY_TYPES = ['road', 'trail', 'walking', 'cycling', 'mountainbiking'] as const;
export type ActivityType = (typeof ACTIVITY_TYPES)[number];

/** Of everything from before there were types, and the first choice on a new phone. */
export const FIRST_TYPE: ActivityType = 'road';

type Rules = {
  /** Faster than this, GPS must be wrong. In metres per second. */
  maxSpeedMps: number;
  /** Whether it shows km/h instead of min/km. */
  usesSpeed: boolean;
  /** The last word of the name from Draf. */
  word: string;
  /** For other apps. */
  gpx: string;
};

/** 36 km/h. */
const ON_FOOT = { maxSpeedMps: 10, usesSpeed: false } as const;
/** 100 km/h. */
const ON_WHEELS = { maxSpeedMps: 100 / 3.6, usesSpeed: true } as const;

const RULES: Record<ActivityType, Rules> = {
  road: { ...ON_FOOT, word: 'Run', gpx: 'running' },
  trail: { ...ON_FOOT, word: 'Run', gpx: 'trail_running' },
  walking: { ...ON_FOOT, word: 'Walk', gpx: 'walking' },
  cycling: { ...ON_WHEELS, word: 'Ride', gpx: 'cycling' },
  mountainbiking: { ...ON_WHEELS, word: 'Ride', gpx: 'mountain_biking' },
};

export const rulesOf = (type: ActivityType): Rules => RULES[type];

export const isActivityType = (value: unknown): value is ActivityType =>
  (ACTIVITY_TYPES as readonly unknown[]).includes(value);

/** From a file: one without a type is older, and one with an unknown type is newer than this version. */
export const readActivityType = (value: unknown): ActivityType => (isActivityType(value) ? value : FIRST_TYPE);

/** In km/h. Null without a pace; anyone can make a link with a pace of 0. */
export const speedOf = (paceSPerKm: number | null): number | null =>
  paceSPerKm !== null && paceSPerKm > 0 ? 3600 / paceSPerKm : null;
