# Plan: Project website and new README

- **Intent:** [intent-008](intent.md)
- **Date:** 2026-12-24
- **Pull request:** not opened yet
- **Check:** reviewer and tester. It is a new public website with privacy claims, and its
  workflow can publish.

## Affected parts

| Part | Change |
|---|---|
| `src/site/` | The website: one HTML page, one stylesheet, icon, fonts and their licences |
| `scripts/site.test.mjs` | Checks the website's promises with Node's own test runner |
| `.github/workflows/site.yml` | Runs those checks and publishes `src/site/` from `main` |
| `README.md` | Rewritten around the Android app |
| `docker/android-build/README.md` | Release steps |
| ADR 003, ADR 004, system design | Where the website is hosted, and what is built today |

## Steps

1. Build the page from the approved mockup, with the fonts as separate files.
2. Add the checks and the workflow. Actions are pinned to a commit.
3. Rewrite the README and add the release steps.
4. Compare the page with the mockup, and have both agents check the work.

## How to verify

- `node --test scripts/site.test.mjs`
- Open `src/site/index.html` at 320, 390 and 1280 pixels wide, and use it with the keyboard.
- Compare the claims with `app.config.ts`, `sign.sh`, `backupFiles.ts` and the app design.
- Check the relative links in the changed Markdown files.

## Risks

- Merging publishes the site. **Do not merge before the first release with English as the
  default language exists.** Until then the download button gives a 404 error.
- If GitHub Pages is not enabled yet, the publishing job fails and nothing goes live. Enable
  Pages and run the workflow again.
- The English texts in the example screens are our own translation until the English app is
  finished. Compare them before merging.
- The workflow can only really be tested on `main`.
