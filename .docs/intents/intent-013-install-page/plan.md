# Plan: A page that explains how to install Draf

## Affected parts

- `src/site/install.html`: the new page.
- `src/site/index.html` and `site.css`: links instead of steps, a target for the checksum link
  and the new styles.
- `scripts/build-site.mjs`: fill in the latest release on every page, not only the home page.
- `scripts/site.test.mjs`: check both pages, the links between them and the built site.
- `README.md`: link to the new page.

The workflow does not change: it already publishes all of `src/site/` and runs after a release.

## Steps

1. Build both pages from the approved mockups.
2. Make the build script fill every page, before it writes anything.
3. Extend the checks, and break the pages on a scratch copy to see them fail.
4. Compare the built pages with the mockups at 1200 and 320 pixels wide.
5. Have the agents check the work.

## Risks

- A page that the build script skips would show `{{URL}}` and have a broken download button.
  A test builds the whole site and looks for placeholders.
- The steps can become outdated. The page shows when they were last checked.

## Verification

- `node --test scripts/site.test.mjs scripts/version.test.mjs`
- Rendered pages: styling, no sideways scrolling at 320 pixels, keyboard focus and contrast.
- The facts on the page against the sources in the intent.

## Check

`reviewer` and `tester`: this is a new page, and a mistake in the build script would break the
download button on the live site.

## Test result

- `node --test scripts/site.test.mjs scripts/version.test.mjs`: 17 passed. Six deliberate
  breaks on a scratch copy were all noticed.
- The site built from the real 0.1 release matches the mockups and does not scroll sideways at
  320 pixels wide.
- Reviewer and tester: approved `f39d53d`, without fixes. Their remarks are in the pull request.
- Not tested: a real phone, publishing by GitHub Actions, and browsers other than Chrome.

## Pull request

- https://github.com/dev-marc/draf/pull/11
