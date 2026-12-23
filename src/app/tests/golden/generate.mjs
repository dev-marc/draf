// Writes tests/fixtures/synthetic/app-two-segments.gpx from the fixed input next to this file.
// Deliberately independent of src/app/src: it is a second implementation of section 5 of the contract.
// Run: node src/app/tests/golden/generate.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const path = (relative) => fileURLToPath(new URL(relative, import.meta.url));
export const INPUT = path('./app-two-segments.input.json');
export const OUTPUT = path('../../../../tests/fixtures/synthetic/app-two-segments.gpx');

const allowed = (code) => code === 9 || code === 10 || code === 13 || (code >= 0x20 && code <= 0xd7ff)
  || (code >= 0xe000 && code <= 0xfffd) || code >= 0x10000;
const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' };
// Iterating a string yields whole code points; a lone surrogate comes out as a surrogate code.
const text = (value) => [...value].filter((c) => allowed(c.codePointAt(0))).map((c) => entities[c] ?? c).join('');

export function build({ name, run, segments }) {
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<gpx version="1.1" creator="Draf" xmlns="http://www.topografix.com/GPX/1/1">',
    `  <metadata><time>${new Date(run.startedAt).toISOString()}</time></metadata>`,
    '  <trk>',
    `    <name>${text(name)}</name>`,
    '    <type>running</type>',
  ];
  for (const segment of segments) {
    const points = segment.fixes.filter((f) => f.acc === null || f.acc <= 30);
    if (points.length === 0) continue;
    lines.push('    <trkseg>');
    for (const p of points) {
      const ele = p.mslAlt === null ? '' : `<ele>${p.mslAlt.toFixed(1)}</ele>`;
      lines.push(`      <trkpt lat="${p.lat.toFixed(7)}" lon="${p.lon.toFixed(7)}">${ele}<time>${new Date(p.t).toISOString()}</time></trkpt>`);
    }
    lines.push('    </trkseg>');
  }
  lines.push('  </trk>', '</gpx>', '');
  return lines.join('\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url))
  writeFileSync(OUTPUT, build(JSON.parse(readFileSync(INPUT, 'utf8'))));
