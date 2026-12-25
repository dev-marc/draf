# Plan: Public security checks

- **Intent:** [intent-014](intent.md)
- **Date:** 2026-12-25
- **Pull request:** [dev-marc/draf#15](https://github.com/dev-marc/draf/pull/15)
- **Check:** reviewer and tester. It is a new feature about security that decides whether a
  release is made.

## Affected parts

| Part | Change |
|---|---|
| `docker/android-build/` | The build also lists the npm packages and Android libraries in the app, as an SBOM |
| `scripts/security.mjs` | Applies the rules of ADR 006: what stops a release, exceptions, the report for the website, and the issue |
| `.github/security-exceptions.json` | Public exceptions for packages. Empty now |
| `.github/actions/security-report/` | Runs OSV-Scanner on an SBOM; for a release it also gets the CodeQL results |
| `own-code.yml` | CodeQL on every pull request, every merge and every week. Badge "Own code" |
| `packages.yml` | Checks the released SBOM after each release and every week, and opens the issue. Badge "Packages" |
| `android.yml` | Checks the new SBOM, waits for the result of `own-code.yml`, attests, and adds the SBOM to the release |
| `site.yml`, `scripts/build-site.mjs`, `src/site/` | The section with the results, also published every week |
| `src/app/package.json` | Newer `domutils`, which fixes both high findings of 2026-12-25 |
| README, `SECURITY.md`, build guide | Badges, what is checked, how to report and how to make an exception |

## Choices

- `sbom.mjs` reads `package-lock.json` itself. `npm sbom --omit dev` (npm 11.19) listed only 45
  packages for this app, without `expo` and `react-native`. A small Gradle task lists the Android
  libraries. This needs no CycloneDX tools, so there are fewer new dependencies than approved.
- The build fails if core packages are missing from the SBOM. The check fails if OSV-Scanner
  did not look at every package in it. Otherwise an incomplete list would look like a good result.
- OSV-Scanner accepts the SBOM directly, so the fallback in the intent is not needed.
- A release looks up the run of `own-code.yml` for its own commit, so the result cannot belong
  to other code.
- For the website, a fix in Draf's own code counts only if it was there when CodeQL checked the
  released commit. A finding that is new on `main` counts right away, also if the release does
  not have it: rather too strict than too positive.
- A "false positive" also needs an end date, because ADR 006 has no exceptions without one.
- The SBOM is copied in a step without the signing key, and only if it is a normal file. The
  build container runs code from others and could have made it a link to that key.
- The badge "Packages" also looks at the newest build on `main`, so it is red when a new package
  stops a release.
- If CodeQL has no result of the last 8 days, the website is not published.
- The attestations are made in the job that publishes, not where npm and Gradle packages run.
- `domutils` gets a new major version through `overrides`. Only the CSS part of
  `react-native-svg` uses it, and Draf does not use that part.
- Every time the website is published, it checks the release again. If that fails, nothing is
  published and the old page stays.

## How to verify

- `node --test scripts/security.test.mjs scripts/site.test.mjs scripts/version.test.mjs`
- In `src/app`: `npm run typecheck`, `npm run test:unit`, `npm run test:ui -- --no-cache`
- A real container build, and OSV-Scanner on its SBOM.
- `actionlint` on the workflows.
- Compare the page with the mockup at 1100 and 320 pixels wide.

## Risks

- Attesting, publishing, the weekly runs and the issue only run after merging.
- When this is merged, `site.yml` and `packages.yml` start at once, but release 0.1 has no SBOM.
  Those runs fail, the page stays as it is and the badge "Packages" is red. After release 0.2 the
  website is published with the new section and the badge is updated.
- CodeQL has never checked this code. A serious finding would stop the first release.
- `SECURITY.md` and the website link to the private report form, which works only after the owner
  turns it on.

## Test result (2026-12-25)

- Type check, 246 unit tests, 119 interface tests and 32 script tests pass; the script tests also
  on Linux. `actionlint` reports nothing.
- A real container build made an SBOM with 508 npm packages and 140 Android libraries.
  OSV-Scanner checked all 648: nothing stops a release, 6 findings are moderate.
- The reviewer and tester first rejected the work. The most serious points: a package from others
  could have copied the signing key into a public file, GitHub would have refused the SBOM and so
  every release, and the website could be too positive. After one fix attempt both approved.
- Not tested: CodeQL on this code, attestations, publishing, the weekly runs, the issue, the
  badges, the private report form and a real phone.
