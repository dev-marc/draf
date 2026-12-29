# Intent: Version 1.4.0, a release per version, no shared links and a page for the QR code

- **ID:** intent-033
- **Status:** approved
- **Date:** 2026-12-29
- **Approved by:** @dev-marc
- **Approval date:** 2026-12-29
- **Relevant ADRs:** new: [ADR 016](../../adr/adr-016-one-branch-per-version.md) and
  [ADR 017](../../adr/adr-017-cloud-api-without-shared-runs.md). Also [ADR 004](../../adr/adr-004-github-pages-project-site.md),
  [ADR 006](../../adr/adr-006-security-checks-gate-releases.md), [ADR 010](../../adr/adr-010-cloud-backup-with-one-password.md) and
  [ADR 011](../../adr/adr-011-app-bundle-and-shared-key-for-google-play.md)
- **Mockups:** [share button](designs/app.html) and [landing page](designs/waarom.html)

## Problem

- Every merge that changes the app is a release, so versions follow each other too quickly and cannot be tried next to the current one.
- One workflow tests, builds, signs, releases and uploads. The Android build takes about 9 minutes.
- Shared links put activities on a server, which does not fit an app that is about privacy.
- There is no page that explains Draf to people who scan a QR code and know little about technology.

## Desired outcome

The owner decides when a version goes out, after trying it. Draf shares images only. A visitor understands why privacy matters, how Draf
protects it, and how to help.

## Affected users and systems

- Everyone who shares an activity or uses the cloud backup, testers, and visitors of the Project Website.
- All workflows and deployments on GitHub, Google Play, Azure and the DNS of `draf.run`.

## 1. Releases

### Workflows

"PR to a version" is a pull request to a branch such as `v1.4.0/main`. "PR to `main`" is the pull request of the whole version.

| Workflow | Runs on | Does |
|---|---|---|
| **Build Android App** | PR to a version, PR to `main` | Unit tests, "Draf PR" to download; for `main` also whether the release notes are new |
| **Build Play Store Assets** | PR to a version, PR to `main` | Draws the images, checks images and texts, shows what changes |
| **Build Cloud API** | PR to a version, PR to `main` | Unit tests and build |
| **Test Project Website** | PR that changes the Project Website, PR to `main` | Tests the pages |
| **Security Scan Code** | Every PR, merge to `main`, weekly | Checks Draf's own code |
| **Security Scan Packages** | Every PR, merge to `main`, weekly | Checks packages from others |
| **Integration Test Cloud API** | PR to `main` | Makes, fills, restores and deletes a backup with simulated storage; tries the version on `draf-trial` in Azure |
| **Publish Play Store (alpha)** | Merge of a version to `main` | Builds and signs, makes the GitHub release, sends the app and changed store texts and images |
| **Publish Cloud API** | Merge of a version to `main` | Publishes to `cloud.draf.run`, and checks that it answers |
| **Publish Project Website** | Merge of a version, after the GitHub release; merge of website changes to `main` | Publishes `draf.run` |

- The three publishing workflows can also be started by hand, from `main` only.
- A PR with only documentation or website changes to `main` skips the workflows for the app, the store and the API.
- A serious security finding stops the app and the Cloud API, as now.
- Publish Google Play Production and Publish Google Play Store Listing disappear. The others are replaced by the ones above.

### Deployments

| Deployment | When | Where |
|---|---|---|
| **Google Play Store** | Merge of a version to `main` | Closed test (alpha) and store page |
| **Project Website** | Merge of a version, or of website changes, to `main` | `draf.run` |
| **Cloud API** | Merge of a version to `main` | `cloud.draf.run` |

They accept only `main` and ask for no approval. Both tables also go into `README.md`.

### Decisions

- **Version:** the merge of `v1.4.0/main` becomes 1.4.0. A version that already exists fails in the pull request.
- **Merging:** only the owner merges, also into a version branch.
- **Draf PR:** one test app for all pull requests, next to the Draf from Google Play. The settings show the version and the number of the pull
  request. It starts empty and has its own cloud backup.
- **Speed:** no Docker on GitHub, and a cache of Gradle for pull requests. The time before and after goes into the pull request. Docker stays for building
  on an own computer.
- **Store images:** the six phone screens in both languages are drawn by the browser that is on GitHub's machines, in the current style, with
  made-up data. They get the new share button and the current image view. After the merge exactly the images from the pull request are sent, or they
  are drawn again if those are gone. The owner approves them in the pull request.
- **If the store page fails,** the testers still get the app, the workflow turns red, and only that job has to run again.
- **GitHub releases** with an APK stay. The README badges with the versions in Google Play disappear. Each workflow that publishes or scans has a badge.
- **Workflow rules:** [`ai-sdlc.md`](../../workflows/ai-sdlc.md) and `AGENTS.md` describe the branches, and that a change of a screen also changes its store image.

## 2. No shared links

- The share button has the image icon at the back and a small share icon in front, and opens the image view directly. The owner chose this over two icons
  next to each other.
- The link view, the card of a shared activity, the marks in the list, the API for links, the page of `share.draf.run` and every text about links
  disappear. This includes the privacy page, store texts, guides, designs and tests.
- The app deletes its table of links when it updates.
- `cloud.draf.run` replaces `share.draf.run`. The release notes say that older versions have no cloud backup.
- The settings `SHARE_STORAGE` and `SHARE_TRUSTED_PROXIES` are also used by the backup. They become `CLOUD_STORAGE` and `CLOUD_TRUSTED_PROXIES`.
- The test dashboard for GPX files in `src/web/` stays. It runs only on an own computer.

## 3. Landing page

- `https://draf.run/nl/waarom`, only in Dutch. The address is printed in a QR code, so it never changes. The owner will probably change the text later.
- Texts come from "Waarom Draf" and the [blog post](https://www.marcmathijssen.nl/2026/12/25/draf/) of the owner, with the photo of the owner. Other sports apps are not named.
- It ends with three ways to help: become a beta tester, install the app, or contribute to the code.
- Like the other pages: no scripts, cookies or statistics. A visit from the QR code is therefore not counted.

## Steps for the owner

These also go into the pull request.

### Before merging 1.4.0 to `main`

1. **DNS:** add a CNAME record `cloud` with the same value as the record `share`.
2. **Azure:** in the portal, open the Static Web App `draf`, **Custom domains**, **Add**, and add `cloud.draf.run`. Wait until it is validated.
3. **Azure settings:** in the same place, **Environment variables**, add `CLOUD_STORAGE` with the value of `SHARE_STORAGE`, and `CLOUD_TRUSTED_PROXIES` with
   the value of `SHARE_TRUSTED_PROXIES`. Leave the old ones for now.
4. **GitHub:** under **Settings**, **Environments**, make the three below. For each, choose **Deployment branches and tags**, **Selected branches and tags**, and add
   only `main`. Do not add required reviewers.

   | Environment | Secrets |
   |---|---|
   | `Google Play Store` | `GOOGLE_PLAY_KEY`, `ANDROID_SIGNING_KEY`, `ANDROID_SIGNING_PASSWORD` |
   | `Project Website` | None |
   | `Cloud API` | `AZURE_STATIC_WEB_APPS_API_TOKEN` |

   GitHub does not show saved secrets. Take the signing key and password from your own backup, the Google Play key from your backup or a new key in Google
   Cloud, and the token from **Manage deployment token** in Azure. `AZURE_STATIC_WEB_APPS_TRIAL_TOKEN` stays a secret of the repository.

### After 1.4.0 is published and works

1. **Remove the old address:** first delete the DNS record `share`, then remove `share.draf.run` under **Custom domains** in Azure.
2. **Azure settings:** delete the settings that start with `SHARE_`. A week later, delete the container `runs`.
3. **GitHub:** delete the environments `google-play`, `google-play-test` and `github-pages`, and the repository secrets `ANDROID_SIGNING_KEY`,
   `ANDROID_SIGNING_PASSWORD` and `AZURE_STATIC_WEB_APPS_API_TOKEN`.
4. **Production:** when you are ready, promote the version in the Play Console.

## Dependencies and costs

- No new packages in the app, the API or the Project Website. The workflows may use GitHub's own actions `setup-java` and `cache`.
- No new costs.

## Out of scope

- Making the store texts, icon or feature graphic automatically.
- Putting an older version back by itself when a check after publishing fails.
- An English version of the landing page, and making the QR code itself.

## Acceptance criteria

1. A PR to a version branch runs the workflows in the table, has no access to the secrets of a deployment, and publishes nothing.
2. "Draf PR" installs next to the Draf from Google Play, and a newer build replaces the older one and keeps its activities.
3. The PR to `main` fails when the version exists, the release notes are old, an image or text breaks Google's rules, or the integration test fails.
4. After the merge, 1.4.0 is in the closed test, on GitHub, on `draf.run` and on `cloud.draf.run`, and only changed store texts and images were sent.
5. No workflow or script can move a version to production.
6. A merge of only documentation publishes nothing. A merge of only the Project Website publishes only that.
7. The pull request states the build time with and without the cache, compared with about 9 minutes.
8. A search finds no reference to shared links or `share.draf.run` outside old intents, ADRs, the steps for removal and the release notes.
9. An update from 1.3.8 keeps all activities and settings, and an existing cloud backup continues at the new address.
10. The share button opens the image view with one tap, and has a clear name for screen readers.
11. `draf.run/nl/waarom` opens, fits a screen of 320 pixels, passes the tests of the Project Website, and matches the mockup.

Installing from Google Play, the real cloud backup and the real deployments can only be checked by the owner or after the merge.

## Open questions

None.
