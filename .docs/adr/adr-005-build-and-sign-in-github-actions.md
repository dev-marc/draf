# ADR 005: Build, sign and release the APK in GitHub Actions

- **Status:** Accepted, extended with an app bundle for Google Play by
  [ADR 011](adr-011-app-bundle-and-shared-key-for-google-play.md), when a release is made and how pull
  requests are signed changed by [ADR 016](adr-016-one-branch-per-version.md)
- **Decision date:** 2026-12-25
- **Record date:** 2026-12-25

## Context

[ADR 004](adr-004-github-pages-project-site.md) publishes APK files as GitHub Releases, but
the owner builds and signs them by hand on their own PC, so that the signing key is never
stored at GitHub. In practice no release has been made, and the download button on the
website does not work. The owner wants every merge that changes the app to become a release,
and an APK from every such pull request to test on their own phone.

The signing key cannot simply be replaced. Android only installs an update signed with the
same key; with another key, runners must uninstall the app and lose their runs.

## Decision

- GitHub Actions builds and signs the APK, and publishes it as a GitHub Release after a merge
  to `main`.
- The signing key and its password are stored as GitHub Actions secrets. The owner adds them
  personally and keeps an own backup, because GitHub does not show a secret again.
- Pull requests from branches in this repository also get an APK signed with the real key.
  Pull requests from forks get no secrets and no APK.
- Signing stays a separate step without network access. The key is not available while npm
  packages and Gradle plugins run.
- One build counter for test builds and releases sets Android's `versionCode`. It only goes
  up. The visible version starts again at 0.1.

## Alternatives

- **Building and signing on the owner's PC (ADR 004):** the key stays private to the owner,
  but every release and test APK is manual work.
- **Building at GitHub and signing on the PC:** the key stays off GitHub, but publishing right
  after a merge is impossible.
- **A separate test app with its own key:** pull requests would not need the real key and
  could not touch real runs. The owner chose not to do this for now.
- **Releasing only after the owner approves a draft:** allows a test of the exact release on a
  phone. The owner prefers to test the pull request and publish right after the merge.

## Consequences

- A merge is enough to release. Merging is therefore also the approval to publish.
- Anyone who can push a branch to this repository, including an agent working for the owner,
  can change the workflow and so reach the key. Write access must stay limited to people and
  tools that the owner trusts with it.
- If the key leaks, others can sign apps that Android accepts as an update of Draf. Replacing
  the key would force runners to uninstall.
- A test APK replaces the real app on the phone and works with the real runs. Going back to an
  older build requires uninstalling, so a backup is needed first.
- Building stays free as long as the repository is public and uses GitHub's standard runners.

## Supersession

This ADR replaces the sentence in ADR 004 that the owner builds and signs the
APK on their own PC and that the key is never stored at GitHub, and its consequence that each
release needs manual steps. The rest of ADR 004 stays valid.

## Sources

- The owner's answers in the interview of 2026-12-25.
- [Using secrets in GitHub Actions](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-secrets),
  including that workflows from forks get no secrets.
- [GitHub Actions billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions),
  for free use in public repositories.
- [Version your app](https://developer.android.com/studio/publish/versioning), for `versionCode`.
