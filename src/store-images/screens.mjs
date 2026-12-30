// The phone screens on the store page of Google Play, as HTML. Texts, colours and icons come from the app itself. The layout is a
// copy, so when a screen of the app changes, also change it here. scripts/store-images.mjs makes the images.
import { readFileSync } from 'node:fs';
import { ACTIVITY_ICONS } from '../app/src/core/activityIcons.ts';
import { GEAR_ICONS } from '../app/src/core/gearIcons.ts';
import { formatDate, formatKm, formatMediumDay, formatMetres, formatMonth, formatMonthName, formatScale, formatSeconds, formatShortDay, formatSpeed, formatTime } from '../app/src/ui/format.ts';
import { ICONS } from '../app/src/ui/icons.ts';
import { colors, mapColors } from '../app/src/ui/tokens.ts';
import { map, points, ROUTE } from './map.mjs';
import { ACTIVITIES, DESCRIPTION, GEAR, MONTHS, TITLES } from './texts.mjs';

/** By language of Google Play: that of the app, and that of its dates and numbers. */
const LOCALES = { 'en-US': ['en', 'en-GB'], 'nl-NL': ['nl', 'nl-NL'] };
export const LANGUAGES = Object.keys(LOCALES);
export const SCREENS = Object.keys(TITLES);

const escape = (text) => String(text).replace(/[&<>"]/g, (character) => `&#${character.charCodeAt(0)};`);

/** The texts of the app. Stops when one is gone, so that an image never misses a text. */
function translator(language) {
  const texts = JSON.parse(readFileSync(new URL(`../app/src/locales/${language}.json`, import.meta.url), 'utf8'));
  return (key, values = {}) => {
    const text = key.split('.').reduce((part, name) => part?.[name], texts);
    if (typeof text !== 'string') throw new Error(`The app has no text "${key}" in ${language}.json.`);
    return escape(text.replace(/\{\{(\w+)\}\}/g, (_, name) => values[name]));
  };
}

const stroke = (path, color, size, weight) => {
  if (!path) throw new Error('The app has no such icon.');
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24"><path d="${path}" fill="none" stroke="${color}" stroke-width="${weight}" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
};
const icon = (name, color = colors.ink, size = 24, weight = 2.2) => stroke(ICONS[name], color, size, weight);
const typeIcon = (type, color = colors.limeText, size = 24) => stroke(ACTIVITY_ICONS[type], color, size, 2);
const gearIcon = (color = colors.limeText, size = 24) => stroke(GEAR_ICONS[GEAR.kind], color, size, 2);

const display = (size, text, color = '') => `<div class="display ${color}" style="font-size:${size}px">${text}</div>`;
const label = (text, color = '') => `<div class="label ${color}">${text}</div>`;
const value = (size, text, unit = '') => `<div class="value">${display(size, text)}${unit && `<span class="small muted">${unit}</span>`}</div>`;
const stat = (name, text, unit) => `<div>${label(name, 'muted')}${value(28, text, unit)}</div>`;

const wordmark = (t) => `<div class="wordmark">${display(32, t('app.name'), 'lime-text')}<i></i></div>`;
const square = (content) => `<div class="square">${content}</div>`;
const button = (content, large = '') => `<div class="row button ${large}">${content}</div>`;

const route = (line, casing, width) => ['casing', 'line'].map((part) => `<polyline points="${points(line)}" fill="none" stroke="${mapColors[part]}" stroke-width="${part === 'casing' ? casing : width}" stroke-linejoin="round" stroke-linecap="round"/>`).join('');

/** Like src/app/src/ui/LabelTags.tsx. */
const labelNames = (t, { labels = [] }) => labels.map((name) => t(`labels.standard.${name}`));
const tags = (t, run) => (run.labels ? `<div class="tags">${labelNames(t, run).map((name) => `<span>${name}</span>`).join('')}</div>` : '');

/** Pace of a run or a swim, or the speed of a ride. */
const rate = (t, locale, { type, rate: of }) => {
  if (typeof of === 'number') return [t('activity.movingSpeed'), formatSpeed(of, locale), t('activity.perHour')];
  return [t('activity.movingPace'), of, t(type === 'swimming' ? 'activity.per100' : 'activity.perKm')];
};

/** Like src/app/src/ui/Tile.tsx. */
const tile = (heading, content, image = '') => `<div class="row tile">${image && `<div class="box">${image}</div>`}<div>${label(heading, 'muted')}${content}</div></div>`;

/** The map while recording, around where the runner is. */
const live = (t, over, height) => `<div class="live" style="height:${height}px">${map([180, 16, 148, 148], over)}<span class="credit">${t('route.attribution')}</span></div>`;
const strip = (t) => `<div class="row strip">${typeIcon('road')}<div><b>${t('type.road')}</b><b>${t('gps.ok')}</b></div></div>`;

/** Drawn like the first style in src/app/src/ui/ShareImage.tsx, at the same size. */
function sharedImage(t, locale, language) {
  const [run] = ACTIVITIES;
  const text = (x, y, size, content, more = '') => `<text x="${x}" y="${y}" font-family="Archivo" font-size="${size}" fill="${colors.ink}" ${more}>${content}</text>`;
  const slanted = (x, y, size, content, color = colors.ink) => `<g transform="translate(${x} ${y}) skewX(-8)"><text font-family="Anton" font-size="${size}" fill="${color}">${content.toUpperCase()}</text></g>`;
  const at = Date.parse(`${run.at}Z`);
  const words = DESCRIPTION[language].split(' ');
  // The app breaks the line at the same word.
  let middle = 1;
  while (words.slice(0, middle + 1).join(' ').length <= 56) middle++;
  const [, pace, unit] = rate(t, locale, run);
  const figures = [[t('record.distance'), formatKm(run.km * 1000, locale), t('record.km', { value: '' }).trim(), 118], [t('activity.movingTime'), run.time, ''], [t('activity.movingPace'), pace, unit, 118]];
  const [start, finish] = [ROUTE[0], ROUTE.at(-1)];
  // About the widths that the app calculates.
  let left = 60 + 48 + GEAR.name.length * 19 + 12;
  const labels = labelNames(t, run).map((name) => {
    const [x, width] = [left, name.length * 17 + 40];
    left += width + 12;
    return `<rect x="${x}" y="136" width="${width}" height="48" fill="${colors.limeSoft}"/>${text(x + width / 2, 170, 28, name, `text-anchor="middle" font-weight="800" style="fill:${colors.limeText}"`)}`;
  }).join('');
  return `<svg class="image" viewBox="0 0 1080 1350"><rect width="1080" height="1350" fill="${colors.bg}"/>
<g transform="translate(60 34) scale(${80 / 24})"><path d="${ACTIVITY_ICONS[run.type]}" fill="none" stroke="${colors.limeText}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></g>
${slanted(162, 70, 44, run.name, colors.limeText)}${text(158, 112, 32, formatDate(at, 0, locale))}
<g transform="translate(60 142) scale(1.5)"><path d="${GEAR_ICONS[GEAR.kind]}" fill="none" stroke="${colors.limeText}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></g>
${text(108, 171, 30, GEAR.name, 'font-weight="800"')}
${labels}${text(60, 238, 38, words.slice(0, middle).join(' '))}${text(60, 284, 38, words.slice(middle).join(' '))}
<svg x="0" y="316" width="1080" height="754">${map([0, 0, 443, 355], `${route(ROUTE, 9, 4.1)}
<rect x="${start[0] - 8.6}" y="${start[1] - 8.6}" width="17.2" height="17.2" fill="${colors.lime}" stroke="${colors.bg}" stroke-width="2.5"/><circle cx="${finish[0]}" cy="${finish[1]}" r="8.6" fill="${colors.ink}" stroke="${colors.bg}" stroke-width="2.5"/>`)}</svg>
<rect x="690" y="1022" width="390" height="44" fill="#fff" fill-opacity=".88"/><text x="1066" y="1053" text-anchor="end" font-family="Archivo" font-size="26" fill="${mapColors.line}">${t('image.credit')}</text>
<rect y="1066" width="1080" height="12" fill="${colors.lime}"/>
${figures.map(([name, figure, of, right], i) => { const x = 60 + i * 320; return text(x, 1144, 24, name.toUpperCase(), 'font-weight="800" letter-spacing=".9"') + slanted(x, 1212, 68, figure) + (of ? slanted(x + right, 1212, 28, of) : ''); }).join('')}
<rect x="60" y="1254" width="960" height="2" fill="#3A3A40"/>${slanted(60, 1310, 36, t('app.name'), colors.limeText)}<g transform="translate(60 1322) skewX(-30)"><rect y="-4" width="66" height="4" fill="${colors.limeText}"/></g>
${text(152, 1306, 22, t('image.slogan'))}${text(1020, 1306, 22, t('image.site'), 'text-anchor="end"')}</svg>`;
}

/** Like src/app/src/ui/TotalsChart.tsx. */
function totalsChart(t, locale, start) {
  const months = MONTHS.toReversed();
  const x = (i) => 42 + (218 * i) / (months.length - 1);
  const y = (part) => 110 - part * 100;
  const text = (at, top, anchor, content) => `<text x="${at}" y="${top}" text-anchor="${anchor}" font-family="Archivo" font-size="12" fill="${colors.inkMuted}">${content}</text>`;
  const km = months.map((of) => of.km);
  const hours = months.map((of) => of.minutes / 60);
  // What the app would choose for these figures.
  const [kmStep, hourStep] = [20, 2];
  const line = (all, step, color, dash = '') => {
    const at = all.map((of, i) => [x(i).toFixed(1), y(of / step / 3).toFixed(1)]);
    return `<polyline points="${at.map((of) => of.join()).join(' ')}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" ${dash}/>
${at.map(([cx, cy]) => `<circle cx="${cx}" cy="${cy}" r="3" fill="${color}" stroke="${colors.surface}" stroke-width="1.5"/>`).join('')}`;
  };
  const dash = 'stroke-dasharray="5 3"';
  const key = (color, name, more = '') => `<div class="row"><svg width="22" height="4"><line x2="22" y1="2" y2="2" stroke="${color}" stroke-width="3" ${more}/></svg><span class="small">${name}</span></div>`;
  const tick = (i, anchor) => {
    const at = start(months.length - 1 - i);
    return text(x(i), 130, anchor, t('statistics.chart.monthTick', { month: formatMonthName(at, locale), year: String(new Date(at).getUTCFullYear() % 100) }));
  };
  return `<div class="card chart">${label(t('statistics.chart.month'))}<div class="row keys">${key(colors.limeText, t('statistics.chart.distance'))}${key(colors.ink, t('statistics.chart.time'), dash)}</div>
<svg viewBox="0 0 300 138">${[0, 1, 2, 3].map((i) => `<line x1="34" x2="268" y1="${y(i / 3)}" y2="${y(i / 3)}" stroke="${colors.line}"/>${text(28, y(i / 3) + 4, 'end', formatScale(i * kmStep, locale))}${text(274, y(i / 3) + 4, 'start', formatScale(i * hourStep, locale))}`).join('')}
${tick(0, 'start')}${tick(5, 'middle')}${tick(11, 'end')}${line(km, kmStep, colors.limeText)}${line(hours, hourStep, colors.ink, dash)}</svg></div>`;
}

const DRAWINGS = {
  '1-record': (t, locale) => {
    const big = (name, figure, unit) => `<div>${label(name)}<div class="value">${display(44, figure)}${unit ? display(20, unit) : ''}</div></div>`;
    const at = [254, 90];
    const arrow = `<g transform="translate(${at.join(' ')}) rotate(-93) scale(1.3)"><path d="M0-5.6L4.2 5.2L0 2.7L-4.2 5.2Z" fill="${colors.lime}" stroke="${colors.bg}" stroke-width=".9" stroke-linejoin="round"/></g>`;
    return `${strip(t)}${live(t, route([...ROUTE.slice(0, 7), at], 3.2, 1.6) + arrow, 368)}
<div class="figures" style="padding:16px 16px 0">${big(t('record.distance'), formatKm(5840, locale), t('record.km', { value: '' }).trim())}${big(t('record.time'), '32:10')}
${big(t('record.currentPace'), '5:18', t('activity.perKm'))}${big(t('record.averagePace'), '5:31', t('activity.perKm'))}</div>
<div style="padding:16px">${button(label(t('record.pause')), 'large')}</div>`;
  },
  '2-types': (t) => `${strip(t)}${live(t, `<circle cx="254" cy="90" r="4" fill="${colors.lime}" stroke="${colors.bg}" stroke-width="1.2"/>`, 268)}
<div style="padding:16px;display:grid;gap:12px">${label(`${t('type.label')}: ${t('type.road')}`)}<div class="types">${Object.keys(ACTIVITY_ICONS).map((type, i) => `<div${i === 0 ? ' class="chosen"' : ''}>${typeIcon(type, i === 0 ? colors.onLime : colors.ink)}</div>`).join('')}</div>
${label(t('gear.title'))}<div class="row choice">${gearIcon(colors.limeText, 28)}<b class="grow">${GEAR.name}</b><i class="arrow down"></i></div>
${button(label(t('record.begin')), 'large')}</div>`,
  '3-activity': (t, locale, language) => {
    const [run] = ACTIVITIES;
    const at = Date.parse(`${run.at}Z`);
    const [pace, figure, unit] = rate(t, locale, run);
    // As with three images, to which the runner can swipe.
    const dots = `<div class="dots">${'<i></i>'.repeat(4)}</div>`;
    const share = `<span class="back">${icon('image', colors.inkMuted, 26, 1.8)}</span><span class="front">${icon('share', colors.limeText, 17, 2.6)}</span>`;
    return `<div class="page"><div class="row">${wordmark(t)}<span class="grow"></span>${square(icon('pencil'))}${square(share)}${square(icon('menu'))}</div>
<div class="row title">${typeIcon(run.type, colors.limeText, 28)}${display(32, run.name)}</div>
<div class="tiles" style="margin-top:-12px">
<div class="row">${tile(t('activity.date'), `<b>${formatMediumDay(at, 0, locale)}</b>`, icon('calendar', colors.limeText, 20))}${tile(t('activity.start'), `<b>${formatTime(at, 0, locale)}</b>`, icon('clock', colors.limeText, 20))}</div>
${tile(t('edit.description'), `<p>${escape(DESCRIPTION[language])}</p>`)}
<div class="card" style="display:grid;gap:20px"><div>${label(t('record.distance'), 'muted')}${display(48, t('record.km', { value: formatKm(run.km * 1000, locale) }), 'lime-text')}</div>
<div class="figures" style="row-gap:20px">${stat(t('activity.movingTime'), run.time)}${stat(pace, figure, unit)}${stat(t('activity.totalTime'), run.time)}${stat(t('activity.averagePace'), figure, unit)}
${stat(t('activity.gain'), formatMetres(27, locale), t('activity.metres'))}${stat(t('activity.loss'), formatMetres(32, locale), t('activity.metres'))}</div></div>
<div class="card" style="display:grid;gap:12px">${label(t('route.title'))}<div style="height:240px">${map([0, 0, 443, 355], route(ROUTE, 9, 4.1))}</div>${dots}</div>
${tile(t('gear.title'), `<b>${GEAR.name}</b>`, gearIcon(colors.limeText, 20))}${tile(t('labels.title'), tags(t, run), icon('tag', colors.limeText, 20))}</div></div>`;
  },
  '4-list': (t, locale) => `<div class="page"><div class="row">${wordmark(t)}<div class="row go">${icon('rocket', colors.ctaInk, 20)}${label(t('record.start'))}</div>${square(icon('chart'))}${square(icon('gear'))}</div>
${display(32, t('list.title'))}${ACTIVITIES.map((run) => {
    const at = Date.parse(`${run.at}Z`);
    const [, figure, unit] = rate(t, locale, run);
    return `<div class="row card item">${typeIcon(run.type)}<div class="grow" style="display:grid;gap:6px"><b style="font-weight:800;line-height:22px">${run.name}</b>${tags(t, run)}
<div class="row" style="gap:8px">${label(formatShortDay(at, 0, locale), 'muted')}<span class="small muted">${formatTime(at, 0, locale)}</span></div>
<div class="value" style="gap:12px">${display(22, t('record.km', { value: formatKm(run.km * 1000, locale) }), 'lime-text')}${display(22, run.time)}${value(22, figure, unit)}</div></div><i class="arrow"></i></div>`;
  }).join('')}</div>`,
  '5-image': (t, locale, language) => `<div class="row top">${display(32, t('image.title'))}${button(icon('share', colors.ctaInk, 20) + label(t('share.send')))}</div>
<div class="page">${sharedImage(t, locale, language)}<div>${label(t('image.style'))}<div class="row choice" style="margin-top:8px"><b class="grow">${t('image.styles.map')}</b><i class="arrow down"></i></div></div><div class="card" style="display:grid;gap:12px">${label(t('share.what'))}<div class="small muted">${t('image.what')}</div>
<div class="row switch"><span class="small">${t('share.trim')}</span><span class="track"><i></i></span></div><div class="small muted">${t('share.trimText')}</div></div></div>`,
  '6-stats': (t, locale) => {
    const figures = (name, { km, minutes, count }, more = '') => `<div class="card total"><div class="row">${label(name)}<span class="grow"></span><span class="small muted">${t('statistics.count', { count })}</span>${more}</div>
<div class="three">${display(20, t('record.km', { value: formatKm(km * 1000, locale) }), 'lime-text')}${display(20, formatSeconds(minutes * 60))}${value(20, formatSeconds((minutes * 60) / km), t('activity.perKm'))}</div></div>`;
    const sum = (key) => MONTHS.reduce((total, of) => total + of[key], 0);
    const start = (ago) => Date.UTC(2026, 11 - ago, 1);
    return `<div class="page compact"><div class="row title">${display(32, t('type.road'))}</div>
<div class="units">${label(t('statistics.units.month'))}${label(t('statistics.units.week'))}</div>
<div>${label(t('statistics.period'), 'muted caption')}<div class="row pick"><b class="grow">${t('statistics.spansShort.months12')}</b><i class="arrow down"></i></div></div>
${figures(t('statistics.total'), { km: sum('km'), minutes: sum('minutes'), count: sum('count') })}
${totalsChart(t, locale, start)}
<div class="groups">${MONTHS.map((of, ago) => figures(formatMonth(start(ago), locale), of, '<i class="arrow down"></i>')).join('')}</div></div>`;
  },
};

/** The page of one image. `css` is the address of style.css. */
export function pageOf(screen, language, css) {
  const [app, locale] = LOCALES[language];
  const [first, second, sub] = TITLES[screen][language];
  const variables = Object.entries(colors).map(([name, color]) => `--${name}:${color}`).join(';');
  return `<!doctype html><html lang="${app}" style="${variables}"><meta charset="utf-8"><title>${screen}</title><link rel="stylesheet" href="${css}">
<body class="${SCREENS.indexOf(screen) % 2 ? 'lime' : 'dark'}"><h1>${escape(first)}<span>${escape(second)}</span></h1><p class="sub">${escape(sub)}</p>
<div class="phone"><div class="screen">${DRAWINGS[screen](translator(app), locale, language)}</div></div></body></html>`;
}
