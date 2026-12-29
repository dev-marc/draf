# Intent: Descriptive names for the workflows

- **ID:** intent-029
- **Status:** approved
- **Date:** 2026-12-28
- **Approved by:** @dev-marc
- **Approval date:** 2026-12-28
- **Relevant ADRs:** [ADR 005](../../adr/adr-005-build-and-sign-in-github-actions.md),
  [ADR 006](../../adr/adr-006-security-checks-gate-releases.md), and
  [ADR 015](../../adr/adr-015-github-uploads-to-google-play.md)

## Problem

- The names under **Actions** on GitHub do not say what a workflow or job does. "Google Play" is about both the store page and production.
- The owner could not tell from an approval request whether it was about the store page or production.

## Desired outcome

Each workflow and job has a name that says what it does. An approval request shows clearly what the owner approves.

## Affected users and systems

- The owner, and anyone who reads the workflows, the badges in the README or the guides.
- The app, website, API and stored activities do not change.

## Decisions

### Workflows

The owner chose these names.

| Old file | Old name | New name |
|------|-----|-----|
| `android.yml` | Android app | Publish Android App to Project Website/Google Play Store (closed test) |
| `google-play.yml` | Google Play | Publish Google Play Store Listing |
| `share.yml` | Shared runs | Publish Web & API |
| `site.yml` | Project website | Publish Project Website |
| `packages.yml` | Packages | Security Scan Packages |
| `security.yml` | Security | Security Scan Code |
| `google-play-production.yml`, new | Google Play, with a version | Publish Google Play Production |

"Publish Web & API" is about share.draf.run. The API is for shared runs and encrypted backups.

### Jobs

| Workflow | Jobs |
|----------|------|
| Publish Android App to Project Website/Google Play Store (closed test) | Test the app · Build and sign the app · Check packages for vulnerabilities · Wait for the code scan · Publish the release on GitHub · Send to closed testers · Update the website · Delete old releases |
| Publish Google Play Store Listing | Check images and texts · List changes in the pull request · Compare with Google Play · Send the store listing to Google |
| Publish Google Play Production | Check images and texts · Move the tested version to production |
| Publish Web & API | Test the web app and API · Check packages for vulnerabilities · Publish to Azure · Remove the trial site |
| Publish Project Website | Check whether the website can be published · Publish the website |
| Security Scan Packages | Test the package check · Check the latest release |
| Security Scan Code | Analyze the code, with the language · Stop on serious findings |

### In general

- **Production** moves to its own workflow. It still needs a version, runs only from `main` and waits for the owner's approval.
- **The app workflow** also says where the app goes, at the owner's request on 2026-12-29. Its file name stays short.
- **File names** match the names (approved by @dev-marc on 2026-12-29, after the first approval; before that they would stay):
  `publish-android-app.yml`, `publish-google-play-store-listing.yml`, `publish-google-play-production.yml`, `publish-web-api.yml`,
  `publish-project-website.yml`, `security-scan-packages.yml` and `security-scan-code.yml`.
- **Build number:** it uses the run number of the app workflow, which starts again at 1 for a renamed file. It therefore continues from 1001
  instead of about 75. This cannot be undone, because Android and Google Play refuse lower numbers. The version stays 1.3.8.
- **The environments** `google-play-test` and `google-play` stay. Renaming them means adding the key again.
- Everything that refers to a workflow by name changes too: the trigger of the package scan, the badges in the README, messages, tests and
  guides. Earlier intents and plans stay as they are.
- No new packages and no costs.

## Out of scope

- Changes in what the workflows do, other than splitting off production.

## Mockups

None: the look of the app and website does not change.

## Order

Changing `android.yml` makes a release. This change is therefore merged together with the next change of the app, so that testers do not get a
version without anything new.

## Acceptance criteria

1. Under **Actions**, GitHub shows the seven names above, and each run shows the job names.
2. The package scan still starts after each run of the app workflow. A test fails when its trigger does not match the name of that
   workflow.
3. A request for approval shows whether it is about the store listing or production.
4. Production cannot start without a version, from another branch or without the owner's approval, and is never cancelled by a newer run.
5. The badges in the README work, and no current guide, message or test uses an old name.
6. The build number keeps counting.

Criteria 1, 3 and 6 can only be checked fully on GitHub after the merge.

## Open questions

None.
