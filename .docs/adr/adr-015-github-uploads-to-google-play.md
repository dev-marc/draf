# ADR 015: GitHub uploads to Google Play

- **Status:** Accepted, the store page and production changed by [ADR 016](adr-016-one-branch-per-version.md)
- **Decision date:** 2026-12-28
- **Record date:** 2026-12-28

## Context

[ADR 011](adr-011-app-bundle-and-shared-key-for-google-play.md) says that the owner uploads each app bundle (AAB) by hand, and that
GitHub gets no access to Google Play. The owner now wants new versions, release notes, store texts and images to go to Google
Play from the release pipeline.

Google has an API for this. It needs a Google account that Draf's pipeline can sign in with. It works only for an app that already has
one version, uploaded by hand.

## Decision

- GitHub Actions uploads to Google Play through Google's own API, from `main` only.
- **Closed test:** after a GitHub release, the same AAB goes to the closed test without a question.
- **Store page:** changed images and texts go to Google only after the owner approves it on GitHub.
- **Production:** only the owner starts this. It moves the version that is in the closed test, and never makes a new build.
- The images, store texts and release notes in this repository are the only source for the store page. What someone changes in the Play
  Console is overwritten by the next approved upload.
- The pipeline signs in with the key of a Google service account that has rights for Draf only. The key is a secret of the GitHub
  environments for Google Play, which accept only `main`. It is not available to a pull request.
- The owner makes that account and its key, and adds the key to GitHub. An agent must not handle it.
- An upload never cancels a review by Google that is still running. It stops with a message.
- If an upload fails, the GitHub release and the website stay as they are.
- The scripts call the API themselves, without packages or actions from others that would get the key.

## Alternatives

- **Uploading by hand, as in ADR 011:** no access for GitHub, but every version and image is manual work, twice for two languages.
- **Signing in without a stored key:** GitHub proves who it is for each run, so no key can leak. It needs more setup at Google. The owner
  chose the stored key.
- **A second service account that can only reach the test:** the job that runs without a question could then not touch production, even
  after a mistake. It means managing two accounts and two keys. It can still be added later.
- **Production after each release, with approval:** most requests would stay open, because the owner tests a version first.
- **Everything automatic, also production:** a mistake would reach every user without anyone looking.

## Consequences

- Whoever has the key can change the store page and release versions of Draf in Google Play, until the owner withdraws it at Google.
  They cannot make a new version with only this key: that also needs the signing key.
- GitHub enforces the approval for the store page and production, not Google. The key itself allows all three. The protection of `main` and of
  the environments therefore matters more.
- Testers get each release without a last look by the owner. Merging is that look.
- The version in the closed test is normally the same as on GitHub. Production can be older.
- Google still reviews, and can refuse or delay an upload.
- Creating the app, choosing the signing key, the first upload, the forms under App content and asking for production access
  stay manual.
- The API has no type for screenshots of foldable phones. Those stay manual too.

## Supersession

This ADR replaces in ADR 011 the decision that the owner uploads the AAB by hand and that GitHub gets no access
to Google Play, and the consequence that the version in Google Play can be older because uploading is manual. The rest of ADR 011 stays
valid, including the shared signing key.

## Sources

- The owner's answers in the interview of 2026-12-28.
- [Description of the Google Play Developer API](https://androidpublisher.googleapis.com/$discovery/rest?version=v3), for the image types,
  release notes, tracks and what happens to a running review. Read on 2026-12-28.
- [Edits](https://developers.google.com/android-publisher/edits), for the first upload by hand, and
  [Getting started](https://developers.google.com/android-publisher/getting_started), for the service account. Only seen in search results on
  2026-12-28, because the pages could not be opened. They are checked during the build.
