# ADR 011: An app bundle and the same signing key for Google Play

- **Status:** Accepted, except for uploading by hand, which is superseded by
  [ADR 015](adr-015-github-uploads-to-google-play.md)
- **Decision date:** 2026-12-27
- **Record date:** 2026-12-27

## Context

[ADR 005](adr-005-build-and-sign-in-github-actions.md) builds, signs and releases an APK in GitHub Actions. The owner
also wants to offer Draf in Google Play. Google Play asks new apps for an Android App Bundle (AAB) and signs the app that
runners receive itself, with Play App Signing. The owner can give Google an existing key for this, or let Google make one.

Android installs an update only if it has the same signing key. Runners who installed the APK have an app that is signed with
the Draf key. After Google has a key, the developer cannot get it back from Google.

## Decision

- Every release has an AAB next to the APK, from the same commit and with the same version and build number.
- The AAB is an extra file of the GitHub Release. The website keeps offering only the APK.
- The owner gives the existing Draf key to Google for Play App Signing. The versions from Google Play and from GitHub
  therefore have the same key.
- GitHub Actions signs the AAB with that same key. There is no separate upload key.
- The owner uploads the AAB in the Play Console by hand. GitHub gets no access to Google Play.
- Signing stays a separate step without network access, as in ADR 005.

## Alternatives

- **A new key made by Google:** Google recommends keeping keys apart, and the Draf key would stay with the owner. But
  runners could not switch between the two versions without uninstalling, which deletes the runs on their phone.
- **A separate upload key:** Google recommends it, because an upload key can be replaced after a leak. It adds little here,
  because the Draf key must stay in GitHub for the APK anyway. It can still be added later.
- **Uploading from GitHub Actions:** saves a manual step, but needs a Google service account and another secret. The owner has
  to set up the first version and the store page by hand anyway.
- **Only Google Play, without an APK:** the owner wants runners to be able to install Draf without Google.

## Consequences

- Google has a copy of the signing key, and signs what runners get from Google Play. Draf cannot take that back.
- If the key leaks, both versions are affected. ADR 005 describes what that means.
- A runner can go from the APK to Google Play and keep the runs, as long as the build number does not go down.
- The version in Google Play can be older than the one on GitHub, because uploading is manual.
- The choice of key has to be made while setting up Play App Signing. The owner does that personally, because an agent must not
  handle the key.
- Google Play has its own rules, such as a privacy policy, a declaration about location and a test before release. They
  can change, and are not part of this decision.

## Supersession

This ADR adds to ADR 005 and replaces nothing in it.

## Sources

- The owner's answers in the interview of 2026-12-27.
- [Sign your app](https://developer.android.com/studio/publish/app-signing), for supplying an own key, using the same key in
  several stores, and the advice about a separate upload key. Read on 2026-12-27.
- Google's help pages about Play App Signing and about testing could not be opened while writing this. The owner checks them in
  the Play Console before supplying the key.
