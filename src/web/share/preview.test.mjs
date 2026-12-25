import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const read = (path) => readFileSync(new URL(path, import.meta.url));
const html = read('index.html').toString().replace(/<!--.*?-->/gs, '');
const tags = Object.fromEntries(
  [...html.matchAll(/<meta (?:property|name)="((?:og|twitter):[^"]+)" content="([^"]+)"/g)].map(([, name, content]) => [name, content]),
);

it('invites people to open the run, with the same text for every run', () => {
  // The complete list: another tag needs a look at privacy first. With og:url, some services lose the key in the link.
  expect(tags).toEqual({
    'og:type': 'website',
    'og:site_name': 'Draf',
    'og:title': 'Check out my run',
    'og:description': 'See the route, pace and splits. This link works for 7 days.',
    'og:image': 'https://share.draf.run/preview.png',
    'og:image:type': 'image/png',
    'og:image:width': '1200',
    'og:image:height': '630',
    'og:image:alt': 'Check out my run. Shared with Draf, the privacy-first run tracking app.',
    'twitter:card': 'summary_large_image',
  });
  // Also counts tags that are written in another way, or twice.
  expect(html.match(/\b(?:og|twitter):/gi)).toHaveLength(Object.keys(tags).length);
  expect(html).not.toMatch(/canonical/i);
});

it('has an image of the promised size that chat apps accept', () => {
  const image = read('public/preview.png');
  expect(image.subarray(1, 4).toString()).toBe('PNG');
  expect([image.readUInt32BE(16), image.readUInt32BE(20)]).toEqual([1200, 630]);
  expect(image.length).toBeLessThanOrEqual(300 * 1024);
});

it('keeps the tab title and stays out of search engines', () => {
  expect(html).toContain('<title>A run shared with Draf</title>');
  expect(html).toContain('<meta name="robots" content="noindex" />');
});
