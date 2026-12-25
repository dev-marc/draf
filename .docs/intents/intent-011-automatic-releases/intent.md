# Intent: Automatic releases with a version number

- **ID:** intent-011 (approved as intent-010; renumbered because another intent got that number first)
- **Status:** approved
- **Date:** 2026-12-25
- **Approved by:** @dev-marc
- **Approval date:** 2026-12-25
- **Relevant ADRs:** [ADR 005](../../adr/adr-005-build-and-sign-in-github-actions.md) (accepted
  2026-12-25), [ADR 004](../../adr/adr-004-github-pages-project-site.md)

## Problem

Releasing the app takes many manual steps, and no release has been made. The download button
on the live website therefore leads to an error. The version, now 1.2.0, is higher than the
owner wants for a young app and must be raised by hand. The file name and the app do not show
which version it is, and a pull request offers no APK to test.

## Desired outcome

Merging a change to the app publishes a new version by itself. The website offers that version
with its number and checksum. The owner can test an APK from each pull request, and the app
shows which build it is.

## Affected users and systems

- Runners who download Draf from the website, and the owner who tests and merges.
- The Android build, GitHub Actions and Releases, the website, the README and the bottom of
  the app's main screen.

## Decisions

### Releases

- A merge to `main` that changes the app builds, signs and publishes a new version right away.
  A change to the build process counts too. A merge with only documentation, tests or website
  changes releases nothing.
- The app tests run first. If a test or the build fails, nothing is published and the website
  keeps the previous version.
- A release holds `draf-<version>.apk` and `draf-<version>.apk.sha256`. Its notes are made from
  the titles of the merged pull requests.
- GitHub keeps the 5 newest releases. Older releases are deleted with their files, but their
  Git tags stay.

### Versions

- Versions start at 0.1 and go up by themselves: 0.2, 0.3, and after 0.9 comes 0.10. Nobody
  edits a number for a normal release.
- The owner can start 1.0 by changing the main number in one place.
- If merges follow each other very quickly, one version may contain more than one of them.
- Test builds and releases share one build number that only goes up. Android uses it as
  `versionCode`. It starts above 3, the number on `main` now, so 0.1 installs over the current
  app and the runs stay.

### Test APK in pull requests

- Every pull request from this repository that changes the app gets an APK, such as
  `draf-0.2-pr12.apk`. The number is the version expected next.
- It is signed with the real key and installs over the normal app, with the real runs.
- It is a download on the GitHub Actions page of the pull request, for people signed in to
  GitHub. It comes as a zip file and is deleted after 14 days. It never becomes a release.
- Pull requests from forks get no APK, because they cannot use the key.

### Website and README

- The website shows only the latest version: its number, release date, download button and
  SHA-256 checksum. A link leads to the earlier versions on GitHub.
- It updates after each release, without a commit. The page still uses no scripts and makes no
  requests to other sites.
- The README links to the website's download section, because the file name now changes.

### App

- The bottom of the main screen, below the activities, shows small grey text such as
  `Draf 0.1 · build 12`. A test build shows `Draf 0.2 · PR 12 · build 15`.
- It is not shown while recording or on other screens, and cannot be pressed.

### Signing key

- The owner adds the key and password as GitHub secrets personally, with steps from the build
  guide. An agent never handles them. The owner's own backup remains necessary.
- The build still checks the APK against the recorded fingerprint.

### Building on a PC

- `scripts/build-android.ps1` keeps working. Such a build shows `local` and is not published.

### Dependencies and costs

- No new dependencies in the app or website. GitHub's own Actions may be added, pinned to a
  commit. There are no costs as long as the repository is public.

## Exclusions

- A separate test app next to the real one.
- Update notices in the app, Google Play and other app stores.
- A list of earlier versions on the website.
- Approval between merging and publishing.

## Mockups

[Mockups of the website and the app's main screen](designs/releases.html), with made-up runs,
build numbers and checksum.

## Acceptance criteria

1. The first merge publishes 0.1, and the next merge that changes the app publishes 0.2. No
   file with a version is edited for this.
2. Tests show that 0.10 follows 0.9, that changing the main number starts 1.0, and that a
   deleted release's number is never used again.
3. A merge with only documentation, tests or website changes makes no release.
4. If a test, the build, the signature check or the manifest check fails, no release is made
   and the website does not change.
5. With a sixth release, only the oldest release is deleted. All tags stay.
6. The download button on the website downloads the latest `draf-<version>.apk`. The shown
   version and checksum belong to that file.
7. A later change to only the website still shows the latest version and checksum.
8. A pull request that changes the app has an APK with its number in the name. A pull request
   from a fork cannot reach the key.
9. The key is not in the repository, logs, artifacts or releases, and is not available while
   packages from others run.
10. The app shows the right version and build number, and the pull request number in a test
    build. This matches the APK's own `versionName` and `versionCode`.
11. The website and app match the mockups. The website still works without scripts and does not
    scroll sideways from 320 pixels wide.
12. The build guide explains adding the secrets, testing a pull request and what to do if a
    release fails.

## Manual test by the owner

| # | Do this | You should see |
|---|---|---|
| 1 | Add the secrets with the steps in the build guide | The pull request builds an APK |
| 2 | Make a backup, then install the pull request's APK over the current app | All runs are still there |
| 3 | Scroll to the bottom of the main screen | The version, pull request and build number |
| 4 | Merge the pull request and wait for the build | Release 0.1 on GitHub, and 0.1 on the website |
| 5 | Download 0.1 from the website and install it | It installs over the test version, and all runs are still there |
| 6 | Compare the file's checksum with the website | They are the same |

## Risks

- Publishing can only be fully tested by merging. Its separate parts are tested beforehand.
- There is no phone test between merging and publishing. A faulty version is fixed by a new one,
  because Android does not install an older version over a newer one.
- After testing a pull request that is not merged, the phone can only return to the normal app
  with the next release, or by uninstalling.
- The secrets must be set before the first merge. Otherwise the build fails and nothing is
  published.

## Open questions

None.
