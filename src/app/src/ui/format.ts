const DAY = { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' } as const;
const WEEKDAY = { ...DAY, weekday: 'short' } as const;
const DATE = { day: 'numeric', month: 'long', year: 'numeric' } as const;
const MONTH = { month: 'long', year: 'numeric' } as const;
const SHORT_DAY = { day: '2-digit', month: '2-digit', year: 'numeric' } as const;
const TIME = { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' } as const;

/** Shows the local time of the run, also when the phone is in another time zone by now. */
const local = (t: number, utcOffsetMin: number, locale: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' })
    .format(t + utcOffsetMin * 60_000)
    // Some versions of Android write "Wednesday, 23 December".
    .replace(',', '');

export const formatDay = (t: number, utcOffsetMin: number, locale: string): string =>
  local(t, utcOffsetMin, locale, DAY);

export const formatShortDay = (t: number, utcOffsetMin: number, locale: string): string =>
  local(t, utcOffsetMin, locale, WEEKDAY);

export const formatDate = (t: number, utcOffsetMin: number, locale: string): string =>
  local(t, utcOffsetMin, locale, DATE);

export const formatMonth = (t: number, locale: string): string => local(t, 0, locale, MONTH);

export const formatTime = (t: number, utcOffsetMin: number, locale: string): string =>
  local(t, utcOffsetMin, locale, TIME);

export const formatShort = (t: number, utcOffsetMin: number, locale: string): string =>
  `${local(t, utcOffsetMin, locale, SHORT_DAY)} ${formatTime(t, utcOffsetMin, locale)}`;

export function formatDuration(ms: number): string {
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

export const formatKm = (metres: number, locale: string): string =>
  new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(
    metres / 1000,
  );

export const formatGearKm = (metres: number, locale: string): string =>
  new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(metres / 1000);

export const DASH = '–';

export const formatSeconds = (seconds: number): string => formatDuration(Math.round(seconds) * 1000);

export const formatPace = (sPerKm: number | null): string => (sPerKm === null ? DASH : formatSeconds(sPerKm));

export const formatSpeed = (kmPerH: number, locale: string): string =>
  new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(kmPerH);

export const formatMetres = (metres: number, locale: string): string =>
  new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(metres);
