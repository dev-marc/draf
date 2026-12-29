# Plan: Version 1.4.0

## Affected parts

| Part | Change |
|---|---|
| `.github/workflows/`, `.github/actions/` | The ten workflows of the intent. What several of them do is in actions: Android SDK, merged version, wait for the code scan, publish to Azure |
| `docker/android-build/` | One script installs the SDK, for Docker and GitHub. Building and signing take their folders from the environment. "Draf PR" with the public test key. Signing without network |
| `scripts/` | Version from the branch name, one change for the app and the store page, store images, checks of the Cloud API, package list of all lock files. Nothing for production |
| `src/store-images/`, `src/store/` | The phone screens as HTML instead of PNG files; new texts |
| `src/app/` | No links, the new share button, `cloud.draf.run`, schema version 10 removes the table of links. The icons are in their own file, so that the store images can use them |
| `src/functions/`, `src/cloud/`, `infra/` | Only the cloud backup, renamed settings, a page that leads to `draf.run` |
| `src/web/` | Only the test dashboard |
| `src/site/` | `nl/waarom.html`, no texts about links, a smaller photo |
| Documentation | README, `AGENTS.md`, workflow rules, guides, designs, notes in the ADRs |

## Risks

- **Workflows that publish cannot run before the merge.** Their logic is in scripts with tests, and `workflows.test.mjs` checks what they need from each other. The
  owner's steps have to be done first; without a secret, a job stops before it publishes anything.
- **Android refuses a lower build number.** The renamed workflows start again at 1, so the number starts at 2000. The last one was about 1000.
- **The cloud backup moves to another address.** The storage stays the same, so existing backups continue.
- **The environment `Project Website`:** GitHub advises the name `github-pages`. If GitHub refuses it, the website stays as it was, and the name has to change.

## Choices during the build

- **Test Project Website runs for every pull request**, not only for changes of the website, because its tests also check the README. It takes less than a minute.
- **Security Scan Packages** checks all lock files in a pull request. The Android libraries are only known after a build, so Build Android App checks the complete list.
- **App and store page go to Google in one change,** because Google reviews one at a time. If the store page is refused, the app is sent alone.
- **A PR to `main` from another branch** fails if it changes more than documentation or the Project Website, because its name has no version.
- **The photo on the website** is now a JPG of 160 kB instead of a PNG of 1.5 MB, because the QR code is mostly opened on mobile data.
- **The trial in Azure** is part of Integration Test Cloud API.

## Check

`reviewer` and `tester`: this changes privacy, stored data, security and releases.

## Result

- `reviewer` and `tester` approve, after two fix attempts. They found that a merge of documentation could replace a version that waits, and tests that
  could not fail. All fixed.
- Passed: 465 unit and 314 interface tests of the app, 95 of the test dashboard, 107 of the scripts and 34 of the API.
- Only after the merge: publishing to Google Play, Azure and the Project Website.
- Pull request: [dev-marc/draf#31](https://github.com/dev-marc/draf/pull/31), with the QA report and the owner's steps. All checks on GitHub pass, including the backup
  with simulated storage and the trial in Azure.
- After merging that pull request, the Cloud API was published, but the app was not: "Sign the app" failed, because the newer `sudo` of
  Ubuntu 26.04 does not keep the environment. The environment now goes through a file, and pull requests sign in the same way. A second pull
  request from `v1.4.0/main` publishes 1.4.0. The `reviewer` approves this fix.
