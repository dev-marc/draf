import type { Fix } from '../types';

/** The parts of a route, without a line between them. Empty without GPS. */
export type Route = Fix[][];

/** Far beyond any real activity: more than five days with a point per second. */
const MAX_POINTS = 500_000;
/** A mark in the file only counts as a break when it takes longer. Most laps follow each other directly. */
const BREAK_MS = 3000;
/** Without a mark. Strava leaves those out of its own GPX files. */
const LONG_BREAK_MS = 120_000;
/** The clock of the phone may be behind. A point far in the future would hide all that follow. */
const AHEAD_MS = 86_400_000;

const damaged = (): Error => new Error('damaged_route');

/** Puts points in parts. What cannot be a point is left out. */
function collector() {
  const route: Route = [];
  let last: number | null = null;
  let hasMark = false;
  let count = 0;
  const latest = Date.now() + AHEAD_MS;
  return {
    route,
    /** The next point may start a new part. */
    mark: () => { hasMark = true; },
    add(t: number, lat: number, lon: number, ele: number): void {
      if (!(t > 0 && t <= latest) || !(Math.abs(lat) <= 90) || !(Math.abs(lon) <= 180) || (lat === 0 && lon === 0)) return;
      if (last !== null && t <= last) return;
      if (++count > MAX_POINTS) throw damaged();
      if (last === null || t - last > (hasMark ? BREAK_MS : LONG_BREAK_MS)) route.push([]);
      route.at(-1)!.push({ t, lat, lon, alt: null, mslAlt: Number.isFinite(ele) ? ele : null, acc: null });
      last = t;
      hasMark = false;
    },
  };
}

/** The text of the first element with this name. */
function textOf(xml: string, name: string): string {
  const start = xml.indexOf(`<${name}>`);
  const end = start === -1 ? -1 : xml.indexOf('<', start + 1);
  return end === -1 ? '' : xml.slice(start + name.length + 2, end);
}

const attribute = (tag: string, name: 'lat' | 'lon'): number =>
  Number.parseFloat((name === 'lat' ? /\slat=["']([^"']*)/ : /\slon=["']([^"']*)/).exec(tag)?.[1] ?? '');

type XmlFormat = { root: string; point: string; marks: string[]; read: (point: string) => [t: string, lat: number, lon: number, ele: number] };

const GPX: XmlFormat = {
  root: 'gpx', point: 'trkpt', marks: ['<trkseg'],
  read: (point) => {
    const tag = point.slice(0, point.indexOf('>'));
    return [textOf(point, 'time'), attribute(tag, 'lat'), attribute(tag, 'lon'), Number.parseFloat(textOf(point, 'ele'))];
  },
};
const TCX: XmlFormat = {
  root: 'TrainingCenterDatabase', point: 'Trackpoint', marks: ['<Track>', '<Lap'],
  read: (point) => [
    textOf(point, 'Time'), Number.parseFloat(textOf(point, 'LatitudeDegrees')), Number.parseFloat(textOf(point, 'LongitudeDegrees')),
    Number.parseFloat(textOf(point, 'AltitudeMeters')),
  ],
};

/** Looks for the few elements that count. A full XML parser would be much slower on files of several MB. */
function readXml(xml: string, { root, point, marks, read }: XmlFormat): Route {
  // The end is missing when the file was cut off.
  if (!xml.includes(`<${root}`) || !xml.includes(`</${root}>`)) throw damaged();
  const { route, mark, add } = collector();
  const [open, close] = [`<${point}`, `</${point}>`];
  const next = marks.map((name) => xml.indexOf(name));
  // Only looked for again once it was passed. Otherwise every point without an end would search the rest of the file.
  let end = xml.indexOf(close);
  for (let at = xml.indexOf(open); at !== -1;) {
    marks.forEach((name, i) => {
      while (next[i] !== -1 && next[i]! < at) {
        mark();
        next[i] = xml.indexOf(name, next[i]! + 1);
      }
    });
    const following = xml.indexOf(open, at + 1);
    if (end !== -1 && end < at) end = xml.indexOf(close, at);
    // A point without content has no time.
    if (end !== -1 && (following === -1 || end < following)) {
      const [time, lat, lon, ele] = read(xml.slice(at, end));
      add(Date.parse(time), lat, lon, ele);
    }
    at = following;
  }
  return route;
}

export const readGpx = (xml: string): Route => readXml(xml, GPX);
export const readTcx = (xml: string): Route => readXml(xml, TCX);

/** 31 December 1989, from which FIT counts seconds. */
const FIT_EPOCH_S = 631_065_600;
const DEGREES = 180 / 2 ** 31;
const RECORD = 20;
const EVENT = 21;
const TIMESTAMP = 253;

type Definition = { message: number; isLittle: boolean; fields: { number: number; size: number }[]; extra: number };

/** The binary format of Garmin. Only reads the points, and where the timer stops or starts. */
export function readFit(bytes: Uint8Array): Route {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const { route, mark, add } = collector();
  try {
    const start = view.getUint8(0);
    const end = start + view.getUint32(4, true);
    // ".FIT"
    if (view.getUint32(8, false) !== 0x2e464954 || end > bytes.length) throw damaged();
    const definitions = new Map<number, Definition>();
    let seconds = 0;
    let at = start;
    while (at < end) {
      const header = view.getUint8(at++);
      const isCompressed = (header & 0x80) !== 0;
      if (!isCompressed && (header & 0x40) !== 0) {
        const isLittle = view.getUint8(at + 1) === 0;
        const message = view.getUint16(at + 2, isLittle);
        const count = view.getUint8(at + 4);
        at += 5;
        const fields = Array.from({ length: count }, (_, i) => ({ number: view.getUint8(at + 3 * i), size: view.getUint8(at + 3 * i + 1) }));
        at += 3 * count;
        let extra = 0;
        // Fields of an app or sensor.
        if ((header & 0x20) !== 0) {
          const others = view.getUint8(at++);
          for (let i = 0; i < others; i++, at += 3) extra += view.getUint8(at + 1);
        }
        definitions.set(header & 0x0f, { message, isLittle, fields, extra });
        continue;
      }
      const definition = definitions.get(isCompressed ? (header >> 5) & 0x03 : header & 0x0f);
      if (!definition) throw damaged();
      // Only the last five bits of the time.
      if (isCompressed) seconds += ((header & 0x1f) - (seconds & 0x1f) + 0x20) & 0x1f;
      const { message, isLittle, fields, extra } = definition;
      let [lat, lon, ele, fineEle, event] = [NaN, NaN, NaN, NaN, NaN];
      for (const { number, size } of fields) {
        if (at + size > end) throw damaged();
        if (number === TIMESTAMP && size === 4) seconds = view.getUint32(at, isLittle);
        else if (message === RECORD) {
          if (number <= 1 && size === 4) {
            const place = view.getInt32(at, isLittle);
            const degrees = place === 0x7fffffff ? NaN : place * DEGREES;
            if (number === 0) lat = degrees;
            else lon = degrees;
          } else if (number === 2 && size === 2) {
            const height = view.getUint16(at, isLittle);
            if (height !== 0xffff) ele = height / 5 - 500;
          } else if (number === 78 && size === 4) {
            const height = view.getUint32(at, isLittle);
            if (height !== 0xffffffff) fineEle = height / 5 - 500;
          }
        } else if (message === EVENT && number === 0) event = view.getUint8(at);
        at += size;
      }
      at += extra;
      // The timer.
      if (message === EVENT && event === 0) mark();
      if (message === RECORD) add((seconds + FIT_EPOCH_S) * 1000, lat, lon, Number.isNaN(fineEle) ? ele : fineEle);
    }
  } catch {
    // Also when it ends halfway a value.
    throw damaged();
  }
  return route;
}
