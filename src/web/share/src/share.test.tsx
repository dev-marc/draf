// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { toBase64Url } from '../../../app/src/core/sharing/link';
import type { SharedRun } from '../../../app/src/core/sharing/payload';
import indexHtml from '../index.html?raw';
import privacyHtml from '../privacy.html?raw';
import config from '../public/staticwebapp.config.json';
import { App } from './App';
import i18n, { describePage, pageLanguage, resources } from './i18n';
import { PrivacyPage } from './PrivacyPage';

vi.mock('../../src/components/mapView', () => ({ createMap: vi.fn(() => () => {}) }));

const ID = 'abcdefghijklmnopqrst-_';
const run: SharedRun = {
  version: 1, distanceM: 2345.6, elapsedS: 3725, movingS: 700, paceSPerKm: 330.4, movingPaceSPerKm: 298.6,
  elevationGainM: 12.4, elevationLossM: null,
  splits: [
    { index: 1, distanceM: 1000, durationS: 300, elevationGainM: 5 },
    { index: 2, distanceM: 1000, durationS: 310, elevationGainM: null },
    { index: 3, distanceM: 345.6, durationS: 90, elevationGainM: 0 },
  ],
  chart: [{ km: 0, pace: 300, ele: 10 }, { km: 2.3, pace: 310, ele: 12 }],
  route: [[[-45, -30], [-45.001, -30]]],
};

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
  expect(screen.getByRole('status').textContent).toBe('Loading run…');
  expect(await screen.findByRole('heading', { name: 'Activity' })).toBeTruthy();
  const figures = [...document.querySelectorAll('.figure')].map((figure) => figure.textContent!.trim());
  expect(figures).toEqual([
    'Distance2.35 km', 'Time1:02:05', 'Moving time11:40', 'Pace5:30 /km', 'Moving pace4:59 /km', 'Elevation gain12 m', 'Elevation loss–',
  ]);
  const rows = [...document.querySelectorAll('tbody tr')].map((row) => [...row.children].map((cell) => cell.textContent));
  expect(rows).toEqual([['1', '5:00', '5:00', '5 m'], ['2', '5:10', '5:10', '–'], ['0.35', '1:30', '4:20', '0 m']]);
  expect(panel().open).toBe(false);
  expect(screen.getByText('This run was shared by the runner and disappears after 7 days.')).toBeTruthy();
  const { createMap } = await import('../../src/components/mapView');
  await vi.waitFor(() => expect(createMap).toHaveBeenCalledOnce());
  expect(vi.mocked(createMap).mock.calls[0]![1]).toEqual([{ lat: -45, lon: -30, segment: 0 }, { lat: -45.001, lon: -30, segment: 0 }]);
});

it('never sends the key', async () => {
  const hash = await open();
  await screen.findByText('Activity');
  expect(server.mock.calls.map(([url]) => url)).toEqual([`/api/runs/${ID}`]);
  expect(JSON.stringify(server.mock.calls)).not.toContain(hash.split('.')[1]);
});

it('says so when a run was shared without a map', async () => {
  await open({ ...run, route: [] });
  expect(await screen.findByText('This run was shared without a map.')).toBeTruthy();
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
  expect(await screen.findByText('This run is no longer available.')).toBeTruthy();
  expect(panel().open).toBe(true);
  expect(screen.queryByText(/This run was shared by the runner/)).toBeNull();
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
  expect((await screen.findByRole('alert')).textContent).toBe('The run could not be loaded. Check your internet connection.');
  answers(content);
  fireEvent.click(screen.getByText('Try again'));
  expect(await screen.findByText('Activity')).toBeTruthy();
});

it('opens another link in the same tab', async () => {
  await open();
  await screen.findByText('Activity');
  answers('{}', 404);
  location.hash = (await encrypt('{}')).hash;
  fireEvent(window, new Event('hashchange'));
  expect(await screen.findByText('This run is no longer available.')).toBeTruthy();
});

it('links to the privacy page, which says how to contact the owner', () => {
  render(<App />);
  expect(screen.getByRole('link', { name: 'Privacy' }).getAttribute('href')).toBe('/privacy.html');
  cleanup();
  render(<PrivacyPage />);
  expect(screen.getByRole('link', { name: 'marcmathijssen+draf@gmail.com' }).getAttribute('href')).toBe('mailto:marcmathijssen%2Bdraf@gmail.com');
  expect(screen.getByRole('link', { name: 'on GitHub' }).getAttribute('href')).toBe('https://github.com/dev-marc/draf/security');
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

it('is completely Dutch in a Dutch browser, with Dutch numbers and title', async () => {
  await i18n.changeLanguage(pageLanguage('nl-BE'));
  try {
    describePage('run');
    expect([document.documentElement.lang, document.title]).toEqual(['nl-NL', 'Een run gedeeld met Draf']);
    await open();
    expect(await screen.findByRole('heading', { name: 'Activiteit' })).toBeTruthy();
    expect(document.querySelector('.figure')!.textContent).toContain('2,35 km');
    cleanup();
    describePage('privacy');
    render(<PrivacyPage />);
    expect(document.title).toBe('Privacy van gedeelde runs – Draf');
    expect(screen.getByRole('heading', { name: resources.nl.translation.privacy.title })).toBeTruthy();
  } finally {
    await i18n.changeLanguage('en-GB');
  }
});

it('has the same English titles in the HTML files as in the texts', () => {
  const { run: runTitle, privacy } = resources.en.translation.page;
  expect(indexHtml).toContain(`<title>${runTitle}</title>`);
  expect(privacyHtml).toContain(`<title>${privacy}</title>`);
});

it('may contact only its own server and OpenStreetMap', () => {
  const policy = config.globalHeaders['Content-Security-Policy'];
  expect([...new Set(policy.match(/https?:[^ ;]+/g))]).toEqual(['https://tile.openstreetmap.org']);
  expect(policy).toMatch(/default-src 'none'; script-src 'self';/);
});
