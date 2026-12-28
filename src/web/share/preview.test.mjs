import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { expect, it } from 'vitest';

const read = (path) => readFileSync(new URL(path, import.meta.url));
const { document } = new JSDOM(read('index.html')).window;
const nameOf = (meta) => (meta.getAttribute('property') ?? meta.getAttribute('name') ?? '').trim().toLowerCase();
const tags = [...document.querySelectorAll('meta')]
  .filter((meta) => /^(og|twitter):/.test(nameOf(meta)))
  .map((meta) => [nameOf(meta), meta.content]);

it('invites people to open the activity, with the same text for every activity', () => {
  // The complete list: another tag needs a look at privacy first. With og:url, some services lose the key in the link.
  expect(tags).toEqual([
    ['og:type', 'website'],
    ['og:site_name', 'Draf'],
    ['og:title', 'Check out my activity'],
    ['og:description', 'See the route, figures and splits. This link works for 7 days.'],
    ['og:image', 'https://share.draf.run/preview.png'],
    ['og:image:type', 'image/png'],
    ['og:image:width', '1200'],
    ['og:image:height', '630'],
    ['og:image:alt', 'Check out my activity. Shared with Draf, the privacy-first activity tracker.'],
    ['twitter:card', 'summary_large_image'],
  ]);
  expect(document.querySelector('link[rel~="canonical" i]')).toBeNull();
});

it('has an image of the promised size that chat apps accept', () => {
  const image = read('public/preview.png');
  expect(image.subarray(1, 4).toString()).toBe('PNG');
  expect([image.readUInt32BE(16), image.readUInt32BE(20)]).toEqual([1200, 630]);
  expect(image.length).toBeLessThanOrEqual(300 * 1024);
});

it('keeps the tab title and stays out of search engines', () => {
  expect(document.title).toBe('An activity shared with Draf');
  expect(document.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('noindex');
});
