// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { toBase64Url } from '../../../app/src/core/sharing/link';
import type { SharedRun } from '../../../app/src/core/sharing/payload';
import indexHtml from '../index.html?raw';
import config from '../public/staticwebapp.config.json';
import { App } from './App';
import i18n, { describePage, pageLanguage, resources } from './i18n';

vi.mock('../../src/components/mapView', () => ({ createMap: vi.fn(() => () => {}) }));

const ID = 'abcdefghijklmnopqrst-_';
const run: SharedRun = {
  version: 2, name: 'Hills with Kim', date: '2026-12-20', time: '09:05', distanceM: 2345.6,
  moving: { s: 700, paceSPerKm: 298.6 }, total: { s: 3725, paceSPerKm: 330.4 }, elevation: { gainM: 12.4, lossM: null },
  splits: [
    { index: 1, distanceM: 1000, durationS: 300, elevationGainM: 5 },
    { index: 2, distanceM: 1000, durationS: 310, elevationGainM: null },
    { index: 3, distanceM: 345.6, durationS: 90, elevationGainM: 0 },
  ],
  paces: [{ km: 0, pace: 300 }, { km: 2.3, pace: 310 }], heights: [{ km: 0, ele: 10 }, { km: 2.3, ele: 12 }],
  route: [[[-45, -30], [-45.001, -30]]],
};
/** As versions of the app before 1.2 shared it. */
const oldRun = {
  version: 1, distanceM: 2345.6, elapsedS: 3725, movingS: 700, paceSPerKm: 330.4, movingPaceSPerKm: 298.6,
  elevationGainM: 12.4, elevationLossM: null, splits: run.splits,
  chart: [{ km: 0, pace: 300, ele: 10 }, { km: 2.3, pace: 310, ele: 12 }], route: run.route,
};
const FIGURES = [
  'Distance2.35 km', 'Moving time11:40', 'Moving pace4:59 /km', 'Total time1:02:05', 'Average pace5:30 /km', 'Elevation gain12 m', 'Elevation loss–',
];
const figures = () => [...document.querySelectorAll('.figure')].map((figure) => figure.textContent!.trim());
const headings = () => [...document.querySelectorAll('.share__main h3')].map((heading) => heading.textContent);

const base64 = (...parts: ArrayBuffer[]) =>
  btoa(parts.flatMap((part) => [...new Uint8Array(part)]).map((byte) => String.fromCharCode(byte)).join(''));

/** As the app does it: nonce, text and tag, in base64. */
async function encrypt(text: string) {
  const secret = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt']);
  const nonce = crypto.getRandomValues(new Uint8Array(12));
  const sealed = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, secret, new TextEncoder().encode(text));
  const key = toBase64Url(base64(await crypto.subtle.exportKey('raw', secret)));
  return { hash: `#${ID}.${key}`, content: base64(nonce.buffer, sealed) };
}

const server = vi.fn();
const answers = (content: string, status = 200) => server.mockImplementation(async () => new Response(content, { status }));
async function open(value: unknown = run) {
  const { hash, content } = await encrypt(JSON.stringify(value));
  answers(content);
  location.hash = hash;
  render(<App />);
  return hash;
}
const panel = () => document.querySelector('details')!;

beforeAll(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
});
beforeEach(() => {
  server.mockReset();
  vi.stubGlobal('fetch', server);
  location.hash = '';
});
afterEach(cleanup);

it('shows the figures of the run, with the panel closed and the map on', async () => {
  await open();
  expect(screen.getByRole('status').textContent).toBe('Loading activity…');
  expect(await screen.findByRole('heading', { name: 'Hills with Kim' })).toBeTruthy();
  expect(screen.getByText('Sunday 20 December 2026, 09:05')).toBeTruthy();
  expect(figures()).toEqual(FIGURES);
  const rows = [...document.querySelectorAll('tbody tr')].map((row) => [...row.children].map((cell) => cell.textContent));
  expect(rows).toEqual([['1', '5:00', '5:00', '5 m'], ['2', '5:10', '5:10', '–'], ['0.35', '1:30', '4:20', '0 m']]);
  expect(panel().open).toBe(false);
  expect(screen.getByText('Someone shared this activity with you. It disappears after 7 days.')).toBeTruthy();
  const { createMap } = await import('../../src/components/mapView');
  await vi.waitFor(() => expect(createMap).toHaveBeenCalledOnce());
  expect(vi.mocked(createMap).mock.calls[0]![1]).toEqual([{ lat: -45, lon: -30, segment: 0 }, { lat: -45.001, lon: -30, segment: 0 }]);
});

it('never sends the key', async () => {
  const hash = await open();
  await screen.findByText('Hills with Kim');
  expect(server.mock.calls.map(([url]) => url)).toEqual([`/api/runs/${ID}`]);
  expect(JSON.stringify(server.mock.calls)).not.toContain(hash.split('.')[1]);
});

it('still shows links from before version 1.2', async () => {
  await open(oldRun);
  expect(await screen.findByRole('heading', { name: 'Activity' })).toBeTruthy();
  expect(figures()).toEqual(FIGURES);
  expect(headings()).toEqual(['Splits', 'Route', 'Pace', 'Elevation (m)']);
  expect(document.querySelector('.moment')).toBeNull();
  expect(document.querySelector('.heading svg')).toBeNull();
});

it('shows a ride with its icon, its type and its speed, and no pace', async () => {
  await open({ ...run, type: 'cycling' });
  expect(await screen.findByRole('heading', { name: 'Hills with Kim' })).toBeTruthy();
  expect(document.querySelector('.moment')!.textContent).toBe('Cycling · Sunday 20 December 2026, 09:05');
  expect(document.querySelectorAll('.heading svg')).toHaveLength(1);
  expect(figures().filter((figure) => /speed/i.test(figure))).toEqual(['Moving speed12.1 km/h', 'Average speed10.9 km/h']);
  expect([...document.querySelectorAll('thead th')].map((cell) => cell.textContent)).toContain('Km/h');
  expect(headings()).toEqual(['Splits', 'Route', 'Speed (km/h)', 'Elevation (m)']);
  expect(document.querySelector('tbody tr')!.children[2]!.textContent).toBe('12.0');
  expect(document.querySelector('.share')!.textContent).not.toMatch(/pace|\/km/i);
});

it('shows a swim in minutes per 100 metres, with splits of 500 metres', async () => {
  const splits = [
    { index: 1, distanceM: 500, durationS: 710, elevationGainM: 0 }, { index: 2, distanceM: 500, durationS: 725, elevationGainM: 0 },
    { index: 3, distanceM: 250, durationS: 365, elevationGainM: 0 },
  ];
  await open({
    ...run, type: 'swimming', distanceM: 1250, moving: { s: 1800, paceSPerKm: 1440 }, total: { s: 1875, paceSPerKm: 1500 }, splits,
  });
  await screen.findByRole('heading', { name: 'Hills with Kim' });
  expect(document.querySelector('.moment')!.textContent).toContain('Outdoor swimming');
  expect(figures().filter((figure) => /pace/i.test(figure))).toEqual(['Moving pace2:24 /100 m', 'Average pace2:30 /100 m']);
  const rows = [...document.querySelectorAll('.splits tr')].map((row) => [...row.children].slice(0, 3).map((cell) => cell.textContent));
  expect(rows).toEqual([['m', 'Time', '/100 m'], ['500', '11:50', '2:22'], ['1,000', '12:05', '2:25'], ['250 m', '6:05', '2:26']]);
  expect(headings()).toContain('Pace (min/100 m)');
  expect(document.querySelector('.share')!.textContent).not.toMatch(/speed|km\/h|\/km/i);
});

it('shows a bootcamp like a run', async () => {
  await open({ ...run, type: 'bootcamp', date: undefined, time: undefined });
  await screen.findByRole('heading', { name: 'Hills with Kim' });
  expect(document.querySelector('.moment')!.textContent).toBe('Bootcamp');
  expect(figures()).toEqual(FIGURES);
});

it('shows a walk with its icon and type, and in minutes per kilometre', async () => {
  await open({ ...run, type: 'walking', date: undefined, time: undefined });
  await screen.findByRole('heading', { name: 'Hills with Kim' });
  expect(document.querySelector('.moment')!.textContent).toBe('Walking');
  expect(figures()).toEqual(FIGURES);
});

it('has nothing about a part that the runner did not share, and no map for a shape', async () => {
  const { createMap } = await import('../../src/components/mapView');
  vi.mocked(createMap).mockClear();
  await open({ version: 2, distanceM: 5000, shape: [[[0, 1000], [500, 0], [1000, 700]]] });
  expect(await screen.findByRole('heading', { name: 'Activity' })).toBeTruthy();
  expect([figures(), headings()]).toEqual([['Distance5.00 km'], ['Route']]);
  expect(screen.getByRole('img', { name: 'Shape of the route, north up' })).toBeTruthy();
  expect(screen.queryByText(/OpenStreetMap/)).toBeNull();
  expect(createMap).not.toHaveBeenCalled();
});

it('leaves the climb out of the splits when the runner did not share the elevation', async () => {
  await open({ ...run, elevation: undefined, heights: undefined, splits: [{ index: 1, distanceM: 1000, durationS: 300 }] });
  await screen.findByText('Hills with Kim');
  expect([...document.querySelectorAll('thead th')].map((cell) => cell.textContent)).toEqual(['Km', 'Time', 'Pace']);
  expect(headings()).toEqual(['Splits', 'Route', 'Pace']);
});

it.each([
  [{ time: undefined }, 'Sunday 20 December 2026'], [{ date: undefined }, '09:05'],
])('shows the date and the time apart: %j', async (without, expected) => {
  await open({ ...run, ...without });
  await screen.findByText('Hills with Kim');
  expect(document.querySelector('.moment')!.textContent).toBe(expected);
});

it('shows a name as text only', async () => {
  await open({ ...run, name: '<img src=x>' });
  expect(await screen.findByRole('heading', { name: '<img src=x>' })).toBeTruthy();
});

it('says so when the route was too short to share', async () => {
  await open({ ...run, route: undefined });
  expect(await screen.findByText('This activity was shared without its route.')).toBeTruthy();
});

it.each([
  ['expired or removed', async () => { location.hash = (await encrypt('{}')).hash; answers('{"error":"not_found"}', 404); }],
  ['incomplete', async () => { location.hash = `#${ID}`; }],
  ['without anything', async () => {}],
  ['with the key of another run', async () => { location.hash = (await encrypt('{}')).hash; answers((await encrypt(JSON.stringify(run))).content); }],
  ['with wrong data', async () => { const { hash, content } = await encrypt('{"version":1}'); location.hash = hash; answers(content); }],
  ['with something unreadable', async () => { location.hash = (await encrypt('{}')).hash; answers('***'); }],
])('says that a link %s is not available, with the panel open', async (_, prepare) => {
  await prepare();
  render(<App />);
  expect(await screen.findByText('This activity is no longer available.')).toBeTruthy();
  expect(panel().open).toBe(true);
  expect(screen.queryByText(/Someone shared this activity/)).toBeNull();
  expect(screen.getByRole('link', { name: 'Get Draf for Android' }).getAttribute('href')).toBe('https://draf.run/');
});

it.each([
  ['no connection', () => server.mockRejectedValue(new TypeError('Failed to fetch'))],
  ['an error of the server', () => answers('', 503)],
])('offers to try again after %s', async (_, fail) => {
  const { hash, content } = await encrypt(JSON.stringify(run));
  location.hash = hash;
  fail();
  render(<App />);
  expect((await screen.findByRole('alert')).textContent).toBe('The activity could not be loaded. Check your internet connection.');
  answers(content);
  fireEvent.click(screen.getByText('Try again'));
  expect(await screen.findByText('Hills with Kim')).toBeTruthy();
});

it('opens another link in the same tab', async () => {
  await open();
  await screen.findByText('Hills with Kim');
  answers('{}', 404);
  location.hash = (await encrypt('{}')).hash;
  fireEvent(window, new Event('hashchange'));
  expect(await screen.findByText('This activity is no longer available.')).toBeTruthy();
});

it('links to the privacy page of the website, where the old address goes too', () => {
  render(<App />);
  expect(screen.getByRole('link', { name: 'Privacy' }).getAttribute('href')).toBe('https://draf.run/privacy.html');
  // Installed versions of the app open the old address.
  expect(config.routes).toEqual([{ route: '/privacy.html', redirect: 'https://draf.run/privacy.html', statusCode: 301 }]);
});

it('has every text in both languages, with the same links and values', () => {
  const list = (value: object, path = ''): [string, string][] =>
    Object.entries(value).flatMap(([key, item]) => (typeof item === 'string' ? [[path + key, item]] : list(item, `${path}${key}.`)) as [string, string][]);
  const parts = (text: string) => text.match(/{{\w+}}|<\/?\w+>/g) ?? [];
  const [en, nl] = [list(resources.en.translation), list(resources.nl.translation)];
  expect(nl.map(([key]) => key).sort()).toEqual(en.map(([key]) => key).sort());
  const dutch = new Map(nl);
  for (const [key, text] of en) {
    expect([key, parts(dutch.get(key)!)]).toEqual([key, parts(text)]);
    expect(dutch.get(key)!.trim()).not.toBe('');
  }
});

it.each([
  ['nl', 'nl-NL'], ['nl-NL', 'nl-NL'], ['nl-BE', 'nl-NL'], ['NL-nl', 'nl-NL'],
  ['en-US', 'en-GB'], ['de-DE', 'en-GB'], ['nds', 'en-GB'], ['', 'en-GB'],
])('follows the language of the browser: %s gives %s', (browser, language) => {
  expect(pageLanguage(browser)).toBe(language);
});

it('calls nothing a run, in both languages', () => {
  const texts = (value: unknown): string[] => (typeof value === 'string' ? [value] : Object.values(value as object).flatMap(texts));
  const all = [resources.en, resources.nl].flatMap(texts);
  expect(all.length).toBeGreaterThan(100);
  expect(all.filter((text) => /\bruns?\b|\brunners?\b|loper/i.test(text.replaceAll('draf.run', '')))).toEqual([]);
});

it('has the same names for time and pace as the app', () => {
  const { movingTime, movingPace, time, pace } = resources.nl.translation.figures;
  expect([movingTime, movingPace, time, pace]).toEqual(['Beweegtijd', 'Beweegtempo', 'Totale tijd', 'Gemiddeld tempo']);
});

it('is completely Dutch in a Dutch browser, with Dutch numbers and title', async () => {
  await i18n.changeLanguage(pageLanguage('nl-BE'));
  try {
    describePage();
    expect([document.documentElement.lang, document.title]).toEqual(['nl-NL', 'Een activiteit gedeeld met Draf']);
    await open({ ...run, name: undefined });
    expect(screen.getByRole('status').textContent).toBe('Activiteit laden…');
    expect(await screen.findByRole('heading', { name: 'Activiteit' })).toBeTruthy();
    expect(screen.getByText('zondag 20 december 2026, 09:05')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Privacy' }).getAttribute('href')).toBe('https://draf.run/nl/privacy.html');
    expect(document.querySelector('.figure')!.textContent).toContain('2,35 km');
  } finally {
    await i18n.changeLanguage('en-GB');
  }
});

it('has the same English title in the HTML file as in the texts', () => {
  expect(indexHtml).toContain(`<title>${resources.en.translation.page.run}</title>`);
});

it('may contact only its own server and OpenStreetMap', () => {
  const policy = config.globalHeaders['Content-Security-Policy'];
  expect([...new Set(policy.match(/https?:[^ ;]+/g))]).toEqual(['https://tile.openstreetmap.org']);
  expect(policy).toMatch(/default-src 'none'; script-src 'self';/);
});

it('shows the description with its lines, as text, and nothing without one', async () => {
  await open({ ...run, description: 'Windy.\n<b>With Kim</b>' });
  await screen.findByRole('heading', { name: 'Hills with Kim' });
  expect(document.querySelector('.description')!.textContent).toBe('Windy.\n<b>With Kim</b>');
  expect(document.querySelector('.description b')).toBeNull();
  expect(document.querySelector('.moment + .description')).not.toBeNull();
  cleanup();
  await open();
  await screen.findByRole('heading', { name: 'Hills with Kim' });
  expect(document.querySelector('.description')).toBeNull();
});
