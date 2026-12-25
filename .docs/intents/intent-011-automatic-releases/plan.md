# Plan: Automatic releases with a version number

- **Intent:** [intent-011](intent.md)
- **Date:** 2026-12-25
- **Pull request:** [dev-marc/draf#8](https://github.com/dev-marc/draf/pull/8)
- **Check:** reviewer and tester. It is a new feature that handles the signing key and
  publishes by itself.

## Affected parts

| Part | Change |
|---|---|
| `scripts/version.mjs` | Works out the next version from the Git tags, and which releases to delete. Holds the main number |
| `.github/workflows/android.yml` | Tests, builds and signs the APK; on a pull request it keeps the APK for 14 days, on `main` it publishes a release and updates the website |
| `docker/android-build/` | The build writes the version into the app; signing checks that the APK has it |
| `scripts/build-android.ps1` | Local builds are called `local` and take an optional build number |
| `src/app/` | Version line below the activities; `versionCode` is the build number |
| `src/site/`, `scripts/build-site.mjs`, `site.yml` | The page has placeholders that are filled from the latest release when it is published |
| Guides, README, ADR 004 | New release process |

## Choices

- `src/app/src/version.ts` holds the local values. The build container replaces it in its own
  copy. An environment variable would not do: Gradle's cache does not see it and could reuse
  an app with an old number.
- The build number is the workflow's run number plus 3. Renaming `android.yml` would restart
  that count, so the file must keep its name.
- Main builds run one at a time. A commit that is already released, or older than the last
  release, is refused, so running an old build again cannot publish old code.
- Building and signing are two containers in one job. Only the signing step gets the secrets,
  after the build container has stopped, and it has no network.
- The checksum on the website is the one GitHub calculated for the released file.
- The website is always built from the newest `main`, so a slow app build cannot bring back an
  older page. Without any release, publishing is skipped.
- The workflow can also be started by hand on `main`. GitHub refuses a release when another merge
  has changed a workflow file in the meantime; starting by hand then releases the newest `main`.
- Downloads and the build image are not cached between runs. That is slower but simpler, and
  nothing from a pull request can end up in a release.

## How to verify

- `node --test scripts/version.test.mjs scripts/site.test.mjs`
- In `src/app`: `npm run typecheck`, `npm run test:unit`, `npm run test:ui -- --no-cache`
- A real container build signed with a temporary key; see the build guide.
- `actionlint` on both workflows.
- Compare the page and the app's main screen with the mockups.

## Risks

- Publishing itself runs only after merging. The secrets must be set before that.
- The first run on GitHub may show differences with a build on a PC, such as disk space.

## Test result (2026-12-25)

- Windows and Linux: type check, 246 unit tests, 119 interface tests and 15 website and version
  tests pass. `actionlint` reports nothing.
- The reviewer first rejected the work: three storage tests took longer than Vitest's 5 seconds
  on a slow Linux disk, which could have blocked every release. The limit is now 60 seconds. After
  this one fix attempt the reviewer approved. The tester approved the first version.
- A real container build with a temporary key has the right version, build number and pull request
  number. Signing refuses a wrong version, build number or key.
- The publishing steps ran with a fake `gh`: 0.1 up to 0.11, and only the oldest release deleted.
- Not tested: the workflows on GitHub, publishing, the website update and a real phone.
