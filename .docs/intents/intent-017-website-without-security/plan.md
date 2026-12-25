# Plan: No security information on the website

- **Intent:** [intent-017](intent.md)
- **Branch:** `website-without-security`
- **Pull request:** [dev-marc/draf#16](https://github.com/dev-marc/draf/pull/16)
- **Check:** `reviewer` and `tester`, separately, because this touches the security checks.

## Affected parts

- `src/site/`: the section "Security checks" and its styles.
- `scripts/build-site.mjs`: fills in only the release.
- `scripts/security.mjs`: the report no longer has the date and number of packages, which only the
  website used. The rules do not change.
- `.github/workflows/site.yml`: no security check, weekly run or access to security results.
  `android.yml` no longer passes that access on.
- `README.md`, `SECURITY.md` and `docker/android-build/README.md`.
- ADR 007, and the status of ADR 006.

## Steps

1. Remove the section, and what fills it in.
2. Remove the security check from publishing the website.
3. Point the badges and texts to GitHub, and move the attestation instructions to the README.
4. Replace the tests of the section with tests that it is gone and that the badges lead to GitHub.

## How to verify

- `node --test scripts/security.test.mjs scripts/site.test.mjs scripts/version.test.mjs`
- `actionlint` on the workflows.
- Build the site with a made-up release without an SBOM and compare it with the mockup.
- Open the badge links without signing in.

## Risks

- `scripts/security.mjs` and `android.yml` are in the list of files that make a release. Merging this
  makes a new version of the app, without changes to the app itself.
- Publishing can only be fully tested after merging.

## Test result (2026-12-25)

- 34 script tests pass and `actionlint` 1.7.12 reports nothing. The built page is the same as the
  mockup, and does not scroll sideways at 320 pixels wide.
- The badge links open without signing in. The version 0.4 that is out now has an SBOM.
- The reviewer and tester both approved at the first attempt. Three remarks were handled afterwards:
  a lost test for the newest code check is back, ADR 007 and the README say that reading workflow
  logs needs a GitHub account, and a pull request that changes only the README or `SECURITY.md` now
  runs the test of the badges.
- Not tested: publishing on GitHub and the weekly check, which run only after merging, and a phone.
