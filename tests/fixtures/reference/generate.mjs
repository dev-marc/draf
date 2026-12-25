// Writes the made-up GPX files and cases that the run analysis is compared on. Fixed seeds, so the output never changes.
// Run: node tests/fixtures/reference/generate.mjs
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const START = Date.UTC(2026, 5, 1, 7, 0, 0);
const M_PER_DEG = 111195;

/** Mulberry32: the same row of numbers for the same seed. */
function random(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const trkpt = ({ lat, lon, ele, time }) =>
  `<trkpt lat="${lat}" lon="${lon}">${ele === undefined ? '' : `<ele>${ele}</ele>`}${time === undefined ? '' : `<time>${time}</time>`}</trkpt>`;
const gpx = (segments, name = '') =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="synthetic" xmlns="http://www.topografix.com/GPX/1/1">\n<trk>${name}\n${
    segments.map((points) => `<trkseg>\n${points.map(trkpt).join('\n')}\n</trkseg>`).join('\n')}\n</trk>\n</gpx>\n`;

/**
 * A made-up run in the South Atlantic. `speed(s)` in m/s and `ele(s)` in m at second s; `noise` in m.
 * `skip` leaves out points.
 */
function run({ seed, seconds, step = 1, speed, ele, noise = 1, from = 0, metres = 0, skip = () => false }) {
  const rnd = random(seed);
  const wobble = () => (rnd() + rnd() + rnd() - 1.5) * noise;
  const points = [];
  let north = metres, east = 0, heading = 0.4;
  for (let s = 0; s <= seconds; s += step) {
    const v = speed(s) * step;
    heading += (rnd() - 0.5) * 0.1;
    north += Math.cos(heading) * v;
    east += Math.sin(heading) * v;
    const height = ele?.(s);
    const point = {
      lat: (-45 + (north + wobble()) / M_PER_DEG).toFixed(7),
      lon: (-30 + (east + wobble()) / (M_PER_DEG * Math.SQRT1_2)).toFixed(7),
      ele: height === undefined ? undefined : (height + wobble() / 2).toFixed(1),
      time: new Date(START + (from + s) * 1000).toISOString(),
    };
    if (!skip(s)) points.push(point);
  }
  return points;
}

const files = {
  // 25 minutes of hills with GPS noise, one point per second.
  'noisy-hills': gpx([run({
    seed: 1, seconds: 1500, speed: (s) => 3 + 0.6 * Math.sin(s / 90), ele: (s) => 40 + 18 * Math.sin(s / 170) + 4 * Math.sin(s / 31), noise: 2,
  })], '<name>Noisy hills</name>'),
  // Traffic lights, slow walking, and elevation that is missing now and then.
  'stops': gpx([
    run({
      seed: 2, seconds: 700, speed: (s) => (s % 200 > 160 ? 0 : s % 200 > 140 ? 0.6 : 3.1),
      ele: (s) => (s % 90 < 20 ? undefined : 5 + s / 60), noise: 1.2,
    }),
    run({ seed: 3, seconds: 400, from: 1300, metres: 2500, speed: (s) => (s < 60 ? 0 : 2.8), noise: 2.5 }),
  ]),
  // Three hours with one point per 7 seconds and gaps, as some watches save.
  'long-sparse': gpx([run({
    seed: 4, seconds: 10_800, step: 7, speed: (s) => 2.9 - s / 20_000, ele: (s) => 120 + 60 * Math.sin(s / 1500), noise: 3,
    skip: (s) => s % 1400 > 1300,
  })]),
  // Segments out of order and overlapping, points without a time or valid place, impossible heights.
  'untidy': (() => {
    const first = run({ seed: 5, seconds: 200, speed: () => 3, ele: () => 10 });
    const second = run({ seed: 6, seconds: 200, from: 150, metres: 620, speed: () => 3.3, ele: (s) => 10 + s / 20 });
    first[20].time = undefined;
    first[40].lat = '91';
    first[41].lon = 'NaN';
    first[60].ele = '20000';
    first[61].ele = '-501';
    first[62].ele = 'high';
    second[30].time = second[29].time;
    second[60].time = second[10].time;
    return gpx([second, [], first], '<name>  </name><name> Second name </name>');
  })(),
  // Outliers in rows of one to five points, twice a lasting jump, and a bad first fix.
  'jumps': (() => {
    const points = run({ seed: 7, seconds: 600, speed: () => 3.2, ele: (s) => 30 + s / 50, noise: 0.8 });
    const shift = (from, to, metres) => {
      for (let i = from; i < to; i++) points[i].lat = (Number(points[i].lat) + metres / M_PER_DEG).toFixed(7);
    };
    shift(0, 2, 900);
    shift(50, 51, 200);
    shift(100, 104, 400);
    shift(150, 155, 400);
    shift(300, 601, 5000);
    shift(420, 423, -80);
    return gpx([points]);
  })(),
};

const two = (first, second) => `<gpx><trk><trkseg>${trkpt({ lat: 0, lon: 0, time: first })}${trkpt({ lat: '0.0001', lon: 0, time: second })}</trkseg></trk></gpx>`;
const valid = '<trkseg><trkpt lat="0" lon="0"><time>2026-01-01T09:00:00Z</time></trkpt><trkpt lat="0.00003" lon="0"><time>2026-01-01T09:00:01Z</time></trkpt></trkseg>';
const attributes = (lat) => `<gpx><trk><trkseg><trkpt lat="${lat}" lon="0"><time>2026-01-01T09:00:00Z</time></trkpt></trkseg></trk></gpx>`;

/** Small inputs, each with one peculiarity. */
const cases = {
  'time: offset': two('2026-06-01T09:00:00+02:00', '2026-06-01T09:00:05+02:00'),
  'time: negative offset over midnight': two('2026-05-31T22:30:00-05:30', '2026-05-31T22:30:05-05:30'),
  'time: no zone means UTC': two('2026-06-01T09:00:00', '2026-06-01T09:00:05'),
  'time: seven decimals': two('2026-06-01T09:00:00.1234567Z', '2026-06-01T09:00:05.7654321Z'),
  'time: one decimal': two('2026-06-01T09:00:00.5Z', '2026-06-01T09:00:05.2Z'),
  'time: space instead of T': two('2026-06-01 09:00:00Z', '2026-06-01 09:00:05Z'),
  'time: white space around it': two('\n  2026-06-01T09:00:00Z ', ' 2026-06-01T09:00:05Z\t'),
  'time: no seconds': two('2026-06-01T09:00Z', '2026-06-01T09:01Z'),
  'time: only a date': two('2026-06-01', '2026-06-01T00:00:05Z'),
  'time: day that does not exist': two('2026-02-30T09:00:00Z', '2026-06-01T09:00:05Z'),
  'time: hour that does not exist': two('2026-06-01T25:00:00Z', '2026-06-01T09:00:05Z'),
  'time: leap day': two('2028-02-29T23:59:58Z', '2028-03-01T00:00:03Z'),
  'time: words': two('yesterday', '2026-06-01T09:00:05Z'),
  'time: empty': two('', '2026-06-01T09:00:05Z'),
  'number: exponent': attributes('4.5E1'),
  'number: white space and plus': attributes(' +45.5 '),
  'number: no leading zero': attributes('-.5'),
  'number: trailing dot': attributes('45.'),
  'number: comma': attributes('45,5'),
  'number: hexadecimal': attributes('0x10'),
  'number: empty': attributes(''),
  'number: infinite': attributes('Infinity'),
  'name: from metadata': `<gpx><metadata><name>Meta</name></metadata><trk>${valid}</trk></gpx>`,
  'name: track before metadata': `<gpx><metadata><name>Meta</name></metadata><trk><name>Track</name>${valid}</trk></gpx>`,
  'name: from the second track': `<gpx><trk>${valid}</trk><trk><name>Second</name></trk></gpx>`,
  'name: too long, with an emoji on the edge': `<gpx><trk><name>${'a'.repeat(199)}🏃b</name>${valid}</trk></gpx>`,
  'name: CDATA, entity and comment': `<gpx><trk><name><![CDATA[A <b>]]> &amp; <!-- no -->C&#233;</name>${valid}</trk></gpx>`,
  'name: with an element in it': `<gpx><trk><name>A <b>B</b></name>${valid}</trk></gpx>`,
  'xml: prefix': `<g:gpx xmlns:g="urn:x"><g:trk><g:trkseg><g:trkpt lat="0" lon="0"><g:time>2026-01-01T09:00:00Z</g:time></g:trkpt></g:trkseg></g:trk></g:gpx>`,
  'xml: extensions are skipped': `<gpx><trk><trkseg><trkpt lat="0" lon="0"><extensions><time>1999-01-01T00:00:00Z</time><ele>9</ele></extensions><ele>3</ele><time>2026-01-01T09:00:00Z</time></trkpt></trkseg></trk></gpx>`,
  'xml: points outside a track do not count': `<gpx><wpt lat="1" lon="1"/><rte><rtept lat="1" lon="1"/></rte><trk>${valid}</trk></gpx>`,
  'xml: the last time counts': `<gpx><trk><trkseg><trkpt lat="0" lon="0"><time>2026-01-01T08:00:00Z</time><time>2026-01-01T09:00:00Z</time></trkpt></trkseg></trk></gpx>`,
  'xml: undeclared prefix': `<gpx><trk><x:name>A</x:name>${valid}</trk></gpx>`,
  'xml: capitals in the root': `<GPX><trk>${valid}</trk></GPX>`,
  'xml: harmless document type': `<!DOCTYPE gpx><gpx><trk>${valid}</trk></gpx>`,
  'xml: entity from a file': '<!DOCTYPE gpx [<!ENTITY x SYSTEM "file:///etc/passwd">]><gpx><metadata><name>&x;</name></metadata></gpx>',
  'xml: text after the end': `<gpx><trk>${valid}</trk></gpx>more`,
  'xml: comment after the end': `<gpx><trk>${valid}</trk></gpx><!-- fine -->`,
  'xml: empty file': '',
  'xml: not XML': 'not xml',
  'xml: other format': '<kml/>',
  'xml: cut off': '<gpx><trk><trkseg>',
  'xml: two roots': '<gpx/><gpx/>',
  'xml: no points': '<gpx/>',
  'xml: empty segment': '<gpx><trk><trkseg/></trk></gpx>',
  'xml: no times': '<gpx><trk><trkseg><trkpt lat="0" lon="0"/></trkseg></trk></gpx>',
  'xml: only invalid places': '<gpx><trk><trkseg><trkpt lat="99" lon="0"/></trkseg></trk></gpx>',
  'total: longer than 30 days': two('2026-01-01T00:00:00Z', '2026-02-01T00:00:00Z'),
  'total: exactly 30 days': two('2026-01-01T00:00:00Z', '2026-01-31T00:00:00Z'),
  'total: over 2,000 km': `<gpx><trk><trkseg>${Array.from({ length: 200 }, (_, i) =>
    trkpt({ lat: 0, lon: (i % 2) * 0.17, time: new Date(START + i * 10_000_000).toISOString() })).join('')}</trkseg></trk></gpx>`,
};

const path = (name) => fileURLToPath(new URL(name, import.meta.url));
for (const [name, content] of Object.entries(files)) writeFileSync(path(`../synthetic/${name}.gpx`), content);
writeFileSync(path('cases.json'), `${JSON.stringify(cases, null, 1)}\n`);
