# Intent: Upload releases and the store page to Google Play

- **ID:** intent-028
- **Status:** approved
- **Date:** 2026-12-28
- **Approved by:** @dev-marc
- **Approval date:** 2026-12-28
- **Relevant ADRs:** [ADR 005](../../adr/adr-005-build-and-sign-in-github-actions.md),
  [ADR 006](../../adr/adr-006-security-checks-gate-releases.md),
  [ADR 011](../../adr/adr-011-app-bundle-and-shared-key-for-google-play.md), and
  [ADR 015](../../adr/adr-015-github-uploads-to-google-play.md)

## Problem

- Each version must be downloaded from GitHub and uploaded to the Play Console by hand, with release notes in two languages.
- The images and texts of the store page are not in the repository. Nobody can see in a pull request what changes, or check it
  against Google's rules.

## Desired outcome

After a merge, testers get the new version from Google Play by themselves. A pull request shows what changes on the store page, and nothing
public changes without the owner.

## Affected users and systems

- The owner, and beta testers in Google Play.
- The release workflow, a new folder with the store page, scripts, the build guide and the change workflow.
- The app, website, API and stored activities do not change.

## Decisions

### Source

- One folder in the repository holds, for `en-US` and `nl-NL`: the title, short and full description, release notes, feature graphic, and
  screenshots for phones. The icon is shared.
- Of the 39 images that the owner supplied on 28 December 2026, 15 are the first set: all but those for tablets. They show only made-up
  activities.
- **Phones only:** added at the request of the owner on 28 December 2026, after the approval. The store page has no tablet screenshots,
  and any at Google are removed with the first approved update. Draf can still be installed on a tablet, and the app does not change.
- The builder drafts the store texts. The owner approves them by merging.

### Pull request

- One comment lists which images and texts were added, changed or removed, with links to the images, and shows the release notes. It
  is updated with each push and not repeated. For example:

  > **Google Play:** 2 images changed, 1 text changed
  >
  > - Changed: phone, English, `1-record.png`
  > - Changed: phone, Dutch, `1-record.png`
  > - Changed: short description, Dutch

- A pull request that changes the app or its build has new release notes in both languages. The builder writes them. This
  becomes a rule in the change workflow.
- A check fails when:
  - an image breaks Google's rules for type, file size, pixels, aspect ratio or number;
  - a text is missing or too long: 30 characters for the title, 80 for the short and 4000 for the full description, and 500 for release
    notes;
  - a release would get the same release notes as the version before.

### Uploads

- **Closed test:** after the GitHub release, the AAB of that release goes to the closed test with its release notes, for all testers.
- **Store page:** if images or texts changed, GitHub asks the owner for approval after the merge. This also works for a merge that changes only the
  store page and makes no release. If nothing changed, GitHub asks nothing.
- **Production:** the owner starts a workflow by hand. It moves the version in the closed test to production, with its release notes. It says
  clearly when Google has not given production access yet.
- An upload does everything or nothing. If Google is still reviewing an earlier change, it stops with a message and can be run again.
- A failed upload changes nothing about the GitHub release or the website.

### Access

- As in ADR 015. The build guide gets the steps for the owner: the Google Cloud project, the service account, its rights for Draf, the key,
  and the GitHub environments with approval. It also says how to withdraw the key.
- Without the key, the release itself still works, and the upload is skipped with a clear message.

### In general

- No new packages, no actions from others that get the key, and no expected costs.
- The key and the answers of Google never appear in full in a log.

## Out of scope

- Blocking tablets in Google Play.
- Screenshots of foldable phones, a video, and the forms under App content.
- Making the screenshots automatically, and a zip with the images at the release.
- Releasing to a part of the users, and other tracks than the closed test and production.
- Replying to reviews, and statistics from Google Play.

## Mockups

None: the look of the app and website does not change.

## Order

1. The owner merges version 1.3.6 and uploads it to the closed test by hand, with the supplied images.
2. This change is built on that version.
3. The owner makes the Google key and the GitHub environments with the steps in the build guide.
4. The owner merges. This changes the release workflow, so it makes the next release, which is the first real upload.

## Acceptance criteria

1. Tests show that each rule for images and texts refuses a wrong file with a message that names it. The 15 images pass.
2. The comment is right for an added, changed and removed image and for a changed text, says so when nothing changed, and appears once.
3. A test against an imitation of Google's API shows for each of the three uploads which requests are made, in which order.
4. After an error in the middle, or during a review by Google, nothing is published and the message says why.
5. Production gets exactly the build number that is in the closed test.
6. No workflow for a pull request can read the key. The store page and production cannot start without the owner.
7. Without the key, a release works as it does now.
8. The build guide has all steps for the owner. ADR 011 refers to ADR 015.
9. After the merge, testers get the new version from Google Play, with release notes in English and Dutch.

The last one, the first store page upload and production can only be checked with the real Google Play, after the merge.

## Open questions

To check during the build. None of them changes the goal:

- Whether Google's fingerprint of an image is that of the uploaded file. If not, the pipeline compares with the last upload in Git.
- The technical name of the closed test in the Play Console, which is `alpha` for the standard one.
