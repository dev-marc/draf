import type { RawPoint } from '../../../app/src/core/analysis/analyze';
import { AnalyzeError } from './errors';

export type GpxDocument = {
  name: string | null;
  segments: RawPoint[][];
  /** All track points in the file, including those without a valid place. */
  pointCount: number;
};

export type GpxLimits = { maxBytes: number; maxPoints: number; maxSegments: number };

export const LIMITS: GpxLimits = { maxBytes: 20 * 1024 * 1024, maxPoints: 200_000, maxSegments: 10_000 };

const MAX_NAME_LENGTH = 200;

/** Uses the encoding that the file names; UTF-8 without one. */
export function decode(bytes: Uint8Array): string {
  const head = new TextDecoder('latin1').decode(bytes.subarray(0, 200));
  let encoding = /^\s*<\?xml[^>]*\sencoding\s*=\s*["']([^"']+)["']/.exec(head.replace(/^ï»¿/, ''))?.[1] ?? 'utf-8';
  if (bytes[0] === 0xff && bytes[1] === 0xfe) encoding = 'utf-16le';
  if (bytes[0] === 0xfe && bytes[1] === 0xff) encoding = 'utf-16be';
  try {
    return new TextDecoder(encoding, { fatal: true }).decode(bytes);
  } catch {
    throw new AnalyzeError('invalid_gpx');
  }
}

/** Reads the tracks. Elements are matched without their namespace, as GPX 1.0 and 1.1 differ there. */
export function parseGpx(text: string, limits = LIMITS): GpxDocument {
  const xml = new DOMParser().parseFromString(text, 'application/xml');
  const root = xml.documentElement;
  // Browsers report bad XML as a <parsererror> element. A document type can hold entities, so none are accepted.
  if (!root || root.localName !== 'gpx' || xml.doctype || xml.getElementsByTagName('parsererror').length > 0) {
    throw new AnalyzeError('invalid_gpx');
  }

  const segments: RawPoint[][] = [];
  let trackName: string | null = null;
  let metadataName: string | null = null;
  let pointCount = 0;

  function segment(element: Element): void {
    const points: RawPoint[] = [];
    for (const child of childrenOf(element)) {
      if (child.localName !== 'trkpt') continue;
      if (++pointCount > limits.maxPoints) throw new AnalyzeError('too_large');
      const result = point(child);
      if (result) points.push(result);
    }
    if (points.length === 0) return;
    if (segments.length >= limits.maxSegments) throw new AnalyzeError('too_large');
    segments.push(points);
  }

  for (const child of childrenOf(root)) {
    if (child.localName === 'metadata') {
      for (const item of childrenOf(child)) if (item.localName === 'name') metadataName ??= nameOf(item);
    } else if (child.localName === 'trk') {
      for (const item of childrenOf(child)) {
        if (item.localName === 'name') trackName ??= nameOf(item);
        else if (item.localName === 'trkseg') segment(item);
      }
    }
  }
  return { name: trackName ?? metadataName, segments, pointCount };
}

/** Walks the siblings: indexing `children` can take quadratic time. */
function* childrenOf(element: Element): Generator<Element> {
  for (let child = element.firstElementChild; child; child = child.nextElementSibling) yield child;
}

function point(element: Element): RawPoint | null {
  let ele: number | null = null;
  let t: number | null = null;
  for (const child of childrenOf(element)) {
    if (child.localName === 'ele') {
      const value = numberOf(textOf(child));
      ele = value !== null && value >= -500 && value <= 10_000 ? value : null;
    } else if (child.localName === 'time') {
      t = parseTime(textOf(child));
    }
  }
  const lat = numberOf(element.getAttribute('lat'));
  const lon = numberOf(element.getAttribute('lon'));
  if (lat === null || lon === null || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  return { lat, lon, ele, t };
}

/** Text only: an element inside it means that the file is not GPX. */
function textOf(element: Element): string {
  if (element.firstElementChild) throw new AnalyzeError('invalid_gpx');
  return element.textContent ?? '';
}

function nameOf(element: Element): string | null {
  const value = textOf(element).trim();
  if (value.length <= MAX_NAME_LENGTH) return value || null;
  // Never cut an emoji in half.
  const isPair = /[\uD800-\uDBFF]/.test(value[MAX_NAME_LENGTH - 1]!);
  return value.slice(0, isPair ? MAX_NAME_LENGTH - 1 : MAX_NAME_LENGTH);
}

function numberOf(text: string | null): number | null {
  if (text === null || !/^\s*[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?\s*$/i.test(text)) return null;
  const value = Number(text);
  return Number.isFinite(value) ? value : null;
}

const TIME =
  /^\s*(\d{4})-(\d\d)-(\d\d)(?:[T ](\d\d):(\d\d)(?::(\d\d)(\.\d+)?)?)?\s*(?:Z|([+-])(\d\d):?(\d\d))?\s*$/i;

/**
 * Milliseconds since 1970, with decimals. Without a time zone it is UTC, as GPX prescribes; `Date.parse` would
 * take the time zone of the browser and accept days such as 30 February.
 */
export function parseTime(text: string): number | null {
  const match = TIME.exec(text);
  if (!match) return null;
  const part = (index: number) => Number(match[index] ?? 0);
  const [year, month, day, hour, minute, second] = [1, 2, 3, 4, 5, 6].map(part) as [
    number, number, number, number, number, number,
  ];
  const offset = part(9) * 60 + part(10);
  if (hour > 23 || minute > 59 || second > 59 || part(10) > 59 || offset > 14 * 60) return null;
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  if (year === 0 || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  const minutes = hour * 60 + minute - (match[8] === '-' ? -offset : offset);
  return date.getTime() + (minutes * 60 + second + part(7)) * 1000;
}
