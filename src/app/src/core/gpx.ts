import { rulesOf } from './activityType';
import { isUsable } from './distance';
import type { Fix, RunData } from './types';

const ENTITIES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&apos;',
};

function escapeXml(text: string): string {
  return (
    text
      // Everything XML 1.0 forbids. With the u flag, \uD800-\uDFFF only matches lone surrogates.
      .replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '')
      .replace(/[&<>"']/g, (char) => ENTITIES[char] ?? char)
  );
}

const time = (t: number): string => new Date(t).toISOString();
/** toFixed never gives exponent notation in this range. */
const degrees = (value: number): string => value.toFixed(7).replace(/^-(0\.0+)$/, '$1');

function trackPoint(fix: Fix): string {
  // Only height above sea level: the ellipsoid height is about 45 m off in the Netherlands.
  const ele = fix.mslAlt === null ? '' : `<ele>${fix.mslAlt.toFixed(1)}</ele>`;
  return `      <trkpt lat="${degrees(fix.lat)}" lon="${degrees(fix.lon)}">${ele}<time>${time(fix.t)}</time></trkpt>`;
}

/** `keywords` as the runner sees them, without commas. */
export function writeGpx(data: RunData, name: string, keywords: readonly string[]): string {
  const segments = data.segments
    // GPX has no accuracy field, so inaccurate points are left out here.
    .map((segment) => segment.fixes.filter(isUsable))
    .filter((fixes) => fixes.length > 0)
    .flatMap((fixes) => ['    <trkseg>', ...fixes.map(trackPoint), '    </trkseg>']);
  const words = keywords.length === 0 ? '' : `<keywords>${escapeXml(keywords.join(', '))}</keywords>`;
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<gpx version="1.1" creator="Draf" xmlns="http://www.topografix.com/GPX/1/1">',
    `  <metadata><time>${time(data.run.startedAt)}</time>${words}</metadata>`,
    '  <trk>',
    `    <name>${escapeXml(name)}</name>`,
    ...(data.run.description === null ? [] : [`    <desc>${escapeXml(data.run.description)}</desc>`]),
    `    <type>${rulesOf(data.run.type).gpx}</type>`,
    ...segments,
    '  </trk>',
    '</gpx>',
    '',
  ].join('\n');
}

/** File name with the local start time. */
export function gpxFileName(startedAt: number, utcOffsetMin: number): string {
  const local = new Date(startedAt + utcOffsetMin * 60_000).toISOString();
  return `draf-${local.slice(0, 10)}-${local.slice(11, 19).replaceAll(':', '')}.gpx`;
}
