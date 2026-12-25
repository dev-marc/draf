# Plan: Add a runner photo beside "Why Draf"

## Affected parts

- `src/site/index.html`: add the circular runner image to the section.
- `src/site/site.css`: add desktop and mobile layout styles.
- `src/site/runner.png`: add the approved attached image asset.

## Steps

1. Update the "Why Draf" markup and CSS to match the approved mockup.
2. Run the existing project site test.
3. Have a reviewer check the diff and the rendered page.

## Risks

- The portrait photo can be cropped too tightly on a circle.
- Mobile stacking must stay within 320px without sideways overflow.

## Verification

- Run `node scripts/site.test.mjs`.
- Check desktop and 320px mobile layout for the circular image and overflow.

## Test result

- `node scripts/site.test.mjs`: passed, 7 tests.
- Reviewer: approved; no defects found.
- Browser preview: the local page loaded and showed the image in the “Why Draf” section.

## Pull request

- https://github.com/dev-marc/draf/pull/7
