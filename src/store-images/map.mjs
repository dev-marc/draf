// A made-up neighbourhood: no real place, so it shows nobody's route. Units: the map is 443 wide and 355 high.
const MAIN = [
  [[-5, 77], [75, 52], [170, 35], [235, 28], [308, 20], [450, -4]],
  [[-5, 313], [70, 303], [150, 285], [265, 250], [338, 240], [407, 237], [450, 222]],
  [[304, -5], [308, 20], [312, 62], [314, 138], [332, 175], [338, 240], [360, 360]],
];
const STREETS = [
  [[-5, 121], [23, 122], [103, 127], [165, 95], [258, 90], [312, 62], [385, 58], [450, 48]],
  [[-5, 203], [37, 197], [113, 180], [195, 158], [262, 143], [314, 138], [393, 124], [450, 110]],
  [[-5, 243], [55, 250], [130, 235], [208, 222], [262, 192], [332, 175]],
  [[-5, 332], [85, 322], [160, 318], [225, 308], [350, 312], [450, 290]],
  [[14, -5], [18, 70], [23, 122], [37, 197], [55, 250], [69, 303], [85, 360]],
  [[70, -5], [75, 52], [103, 127], [113, 180], [130, 235], [150, 285], [167, 360]],
  [[140, -5], [170, 35], [165, 95], [195, 158], [208, 222], [212, 265], [228, 360]],
  [[224, -5], [235, 28], [258, 90], [262, 143], [262, 192], [282, 246], [300, 360]],
  [[376, -5], [385, 58], [393, 124], [407, 237], [424, 360]],
];
const PARK = [[195, 158], [262, 143], [314, 138], [332, 175], [338, 240], [265, 250], [212, 265], [208, 222]];
/** From start to finish. */
export const ROUTE = [[339, 258], [338, 240], [407, 237], [393, 124], [314, 138], [312, 62], [258, 90], [165, 95], [103, 127], [113, 180], [37, 197], [55, 250], [69, 293]];

export const points = (line) => line.map((point) => point.join(',')).join(' ');

function distance([x, y], [[ax, ay], [bx, by]]) {
  const [dx, dy] = [bx - ax, by - ay];
  const part = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - ax - part * dx, y - ay - part * dy);
}

const isInside = ([x, y], shape) => shape.reduce((inside, [ax, ay], i) => {
  const [bx, by] = shape.at(i - 1);
  return (ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax ? !inside : inside;
}, false);

/** Always the same houses, so that an image only changes when the app or this folder does. */
function buildings() {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const parts = [...MAIN, ...STREETS].flatMap((line) => line.slice(1).map((point, i) => [line[i], point]));
  const result = [];
  for (let y = 6; y < 355; y += 15) {
    for (let x = 6; x < 443; x += 17) {
      const [w, h] = [6 + random() * 5, 5 + random() * 4];
      const center = [x + random() * 5, y + random() * 4];
      if (random() < 0.2 || isInside(center, PARK) || parts.some((part) => distance(center, part) < 10)) continue;
      result.push(`<rect x="${(center[0] - w / 2).toFixed(1)}" y="${(center[1] - h / 2).toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}"/>`);
    }
  }
  return result.join('');
}

const lines = (all, color, width) => all.map((line) => `<polyline points="${points(line)}" stroke="${color}" stroke-width="${width}"/>`).join('');

/** `box` is the visible part, and `over` what is drawn on it. */
export const map = (box, over = '') => `<svg class="map" viewBox="${box.join(' ')}" preserveAspectRatio="xMidYMid slice">
<rect x="-50" y="-50" width="600" height="500" fill="#EAEAE4"/>
<polygon points="${points(PARK)}" fill="#CDEBB0"/><path d="M228 206q10-14 34-12t34 10q-8 6-10 14t-28 6t-30-18" fill="#AAD3DF"/>
<g fill="#D9D4CE">${buildings()}</g>
<g fill="none" stroke-linejoin="round" stroke-linecap="round">${lines(STREETS, '#C9C8C0', 5)}${lines(STREETS, '#FFFFFF', 4.2)}${lines(MAIN, '#D9BC86', 6.6)}${lines(MAIN, '#FBE6B4', 5.6)}</g>
${over}</svg>`;
