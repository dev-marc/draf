/** Made-up files in the formats of an export of Strava. Every place is in the South Atlantic. */
export type Row = {
  id?: string; date?: string; name?: string; kind?: string; description?: string; elapsed?: string; km?: string; metres?: string;
  gear?: string; file?: string; bike?: string; media?: string; tags?: string;
};

const HEADER = [
  'Activiteits-ID', 'Datum van activiteit', 'Naam activiteit', 'Activiteitstype', 'Beschrijving van activiteit', 'Verstreken tijd', 'Afstand',
  'Max. hartslag', 'Uitrusting voor activiteit', 'Bestandsnaam', 'Verstreken tijd', 'Afstand', 'Fiets', 'Media', 'Tag',
];
const quoted = (value: string): string => (/[",\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value);

export const csvOf = (rows: Row[], header = HEADER): string => [header, ...rows.map((row, i) => [
  row.id ?? `${100 + i}`, row.date ?? '20 dec 2026, 08:00:00', row.name ?? 'Rondje', row.kind ?? 'Hardloopsessie', row.description ?? '', row.elapsed ?? '60',
  row.km ?? '5,02', '180', row.gear ?? '', row.file ?? '', '61.0', row.metres ?? '5021.5', row.bike ?? '', row.media ?? '', row.tags ?? '',
])].map((cells) => cells.map(quoted).join(',')).join('\n');

/** 2026-12-20T08:00:00Z, as in the rows above. */
export const START = Date.UTC(2026, 11, 20, 8);

/** `seconds` after the start, going north at 3 m/s. */
type Point = { seconds: number; hasGps?: boolean };
export const points = (from: number, to: number): Point[] => Array.from({ length: to - from + 1 }, (_, i) => ({ seconds: from + i }));

const time = (seconds: number, start: number): string => new Date(start + seconds * 1000).toISOString().replace('.000', '');
const lat = (seconds: number): string => (-45 + (seconds * 3) / 111195).toFixed(7);

export const gpxOf = (parts: Point[][], start = START): string => `<?xml version="1.0" encoding="UTF-8"?>
<gpx creator="StravaGPX" version="1.1"><metadata><time>${time(0, start)}</time></metadata><trk><name>Rondje</name>${parts.map((part) => `
  <trkseg>${part.map(({ seconds }) => `
   <trkpt lat="${lat(seconds)}" lon="-30.0000000">
    <ele>${10 + seconds}</ele>
    <time>${time(seconds, start)}</time>
    <extensions><gpxtpx:hr>150</gpxtpx:hr></extensions>
   </trkpt>`).join('')}
  </trkseg>`).join('')}
</trk></gpx>`;

/** Strava writes spaces before the first line. */
export const tcxOf = (laps: Point[][], start = START): string => `          <?xml version="1.0" encoding="UTF-8"?>
<TrainingCenterDatabase><Activities><Activity Sport="Running"><Id>${time(0, start)}</Id>${laps.map((lap) => `
 <Lap StartTime="${time(lap[0]?.seconds ?? 0, start)}"><DistanceMeters>12.0</DistanceMeters><Track>${lap.map(({ seconds, hasGps = true }) => `
  <Trackpoint><Time>${time(seconds, start)}</Time>${hasGps ? `<Position><LatitudeDegrees>${lat(seconds)}</LatitudeDegrees><LongitudeDegrees>-30.0</LongitudeDegrees></Position>` : ''}<AltitudeMeters>${10 + seconds}</AltitudeMeters></Trackpoint>`).join('')}
 </Track></Lap>`).join('')}</Activity></Activities></TrainingCenterDatabase>`;

type FitPart = { points: Point[]; /** The timer stopped before it. */ stopped?: boolean };

/** `isLittle`: the byte order. `compressed`: only the last bits of the time are in most points. */
export function fitOf(parts: FitPart[], { isLittle = true, compressed = false } = {}): Uint8Array {
  const bytes: number[] = [];
  const add = (value: number, size: number) => {
    const view = new DataView(new ArrayBuffer(4));
    view.setUint32(0, value >>> 0, isLittle);
    const all = [0, 1, 2, 3].map((i) => view.getUint8(i));
    bytes.push(...(isLittle ? all.slice(0, size) : all.slice(4 - size)));
  };
  const define = (local: number, message: number, fields: [number: number, size: number][], developer: number[] = []) => {
    bytes.push(0x40 | (developer.length > 0 ? 0x20 : 0) | local, 0, isLittle ? 0 : 1);
    add(message, 2);
    bytes.push(fields.length, ...fields.flatMap(([number, size]) => [number, size, 0]));
    if (developer.length > 0) bytes.push(developer.length, ...developer.flatMap((size) => [0, size, 0]));
  };
  const seconds = (s: number) => START / 1000 - 631_065_600 + s;
  const degrees = (value: number) => Math.round((value * 2 ** 31) / 180);
  // A point with the time, place, height, heart rate, and three bytes of a sensor.
  define(0, 20, [[253, 4], [0, 4], [1, 4], [2, 2], [3, 1]], [3]);
  define(1, 21, [[253, 4], [0, 1], [1, 1]]);
  define(2, 20, [[0, 4], [1, 4], [78, 4]]);
  for (const { points: list, stopped } of parts) {
    if (stopped) {
      bytes.push(1);
      add(seconds(list[0]!.seconds), 4);
      bytes.push(0, 0);
    }
    list.forEach(({ seconds: s, hasGps = true }, i) => {
      const place = hasGps ? [degrees(Number(lat(s))), degrees(-30)] : [0x7fffffff, 0x7fffffff];
      if (compressed && i > 0) {
        bytes.push(0x80 | (2 << 5) | (seconds(s) & 0x1f));
        place.forEach((value) => add(value, 4));
        add((10 + s + 500) * 5, 4);
        return;
      }
      bytes.push(0);
      add(seconds(s), 4);
      place.forEach((value) => add(value, 4));
      add((10 + s + 500) * 5, 2);
      bytes.push(150, 1, 2, 3);
    });
  }
  const header = new DataView(new ArrayBuffer(12));
  header.setUint8(0, 12);
  header.setUint32(4, bytes.length, true);
  [0x2e, 0x46, 0x49, 0x54].forEach((value, i) => header.setUint8(8 + i, value));
  return new Uint8Array([...new Uint8Array(header.buffer), ...bytes, 0, 0]);
}
