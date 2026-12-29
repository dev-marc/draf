# ADR 016: One branch per version, published when it is merged

- **Status:** Accepted
- **Decision date:** 2026-12-29
- **Record date:** 2026-12-29

## Context

[ADR 005](adr-005-build-and-sign-in-github-actions.md) makes every merge that changes the app a release, and signs the app of
every pull request with the real key. [ADR 015](adr-015-github-uploads-to-google-play.md) lets the owner approve the store page on GitHub
and move a version to production from there.

The owner wants fewer and larger releases, and wants to try a version next to the one from Google Play before it goes out. The
workflows have grown together: one of them tests, builds, signs, releases and uploads.

## Decision

- **Branches:** a version is made on `v1.4.0/main`. Work for it is done on branches next to it, such as `v1.4.0/feature-x`. The version
  number comes from the name of the branch.
- **Publishing:** merging the version branch to `main` publishes the app, the Project Website and the Cloud API. Nothing is published from a pull
  request. Only documentation and the Project Website may go to `main` without a version; that publishes only the Project Website.
- **Building and publishing are separate workflows.** Publishing workflows call the building ones.
- **The real signing key is used only after a merge to `main`.** It is a secret of the GitHub environment "Google Play Store", which accepts only
  `main`. Signing is a separate job on a clean machine, without network access, that runs no code from npm or Gradle.
- **Test app:** a pull request makes "Draf PR", with its own package name and the public test key of the Android project. It is installed next to
  Draf and cannot see its activities.
- **Google Play:** after a merge, the app goes to the closed test (alpha), and store texts and images that differ from those at Google go to the
  store page. There is no separate approval.
- **Store images** are drawn from HTML pages in the repository and are not stored as files, except the icon and the feature graphic.
- **Production:** only the owner does this, in the Play Console. GitHub no longer has a workflow for it.
- **Building without Docker on GitHub.** Builds for a pull request may use a cache. The build that is published does not.

## Alternatives

- **A branch `v1.4.0` with branches below it:** Git cannot have both `v1.4.0` and `v1.4.0/feature-x`.
- **Publishing when the pull request to `main` opens:** each later fix would reach the testers as another version, and a pull request would need the
  key for Google Play.
- **Test builds with the real key:** they can replace Draf on a phone and keep its activities, but not be installed next to it, and code
  that is not merged gets signed.
- **A secret key for the test app:** nobody else could make an update of it. It means another key to manage for an app that only the owner uses.
- **Approving the store page separately:** the page would never run ahead of production, but each version needs another step.
- **Screenshots from a virtual phone:** always match the app, but are slower and fail more often.

## Consequences

- Merging is the only approval. The protection of `main` matters more.
- The store page can show something that is not yet in production. The owner accepts this for now.
- The app that testers get is built again after the merge. It is made from the same code as the last test app, but is not the same file.
- Anyone can sign an app that replaces "Draf PR". It must only be installed from GitHub.
- A problem with the real key only shows after the merge.
- When the layout of the app changes, the pages for the store images must be changed by hand. Texts, colors and icons follow the app.
- GitHub does not know which version is in production, so the README no longer shows it.

## Supersession

This ADR replaces:

- in ADR 005: a release after every merge that changes the app, and signing pull requests with the real key;
- in ADR 015: the approval of the store page, moving a version to production from GitHub, and images in the repository as the only source.

The rest stays valid, including the shared key of [ADR 011](adr-011-app-bundle-and-shared-key-for-google-play.md) and the security checks of
[ADR 006](adr-006-security-checks-gate-releases.md).

## Sources

- The owner's answers in the interview of 2026-12-29.
- The release build of version 1.3.8 on 2026-12-29: 2:09 minutes for the Docker image and 6:02 for Gradle.
- [deploy-pages](https://github.com/actions/deploy-pages), which allows another name than `github-pages` for the environment but does not
  recommend it.
