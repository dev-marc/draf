# Plan: An attractive preview for shared links

- **Intent:** [intent-020](intent.md)
- **Branch:** `share-link-preview`
- **Pull request:** [dev-marc/draf#19](https://github.com/dev-marc/draf/pull/19)
- **Check:** `reviewer` and `tester`, separately, because this concerns the privacy of shared runs.

## Affected parts

- `src/web/share/index.html`: the tags for previews.
- `src/web/share/public/preview.png`: the image, made from `src/web/share/preview.html`. That source is not
  published.
- `scripts/check-share.mjs`: also checks that the image opens on a real server.
- `src/web/README.md`: how to make the image again.

## Steps

1. Add the image, its source and the tags.
2. Test the tags, the size of the image and the absence of `og:url`.
3. Build the page and check it with `scripts/check-share.mjs`.

## How to verify

- In `src/web`: `npm test`, `npm run build` and `npm run build:share`.
- `dist-share` has the tags and the image, and not the source.
- `docker compose --profile share up --build`, then `node scripts/check-share.mjs http://127.0.0.1:5174`.
- After merging, the owner sends a new shared link in a chat app, looks at the preview and opens the run.

## Risks

- Every app decides how it shows and stores a preview. This can only be seen after publishing.
- Merging this publishes the page.

## Test result (2026-12-25)

- 113 web tests pass on Windows and in a Linux container. Both pages build, and `check-share.mjs` passes on
  the local page and API.
- The published files contain the image and not its source. The image is 90 KB, has no metadata and is the same
  file as the mockup.
- The reviewer and tester both approved at the first attempt. Two remarks were handled afterwards: the test now
  also catches tags that are written in another way, and a comment is up to date. The tester approved that too.
- Not tested: how chat apps show the preview. That is only possible after merging.
