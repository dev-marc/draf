# Intent: Project website and new README

- **ID:** intent-008
- **Status:** approved
- **Date:** 2026-12-24
- **Approved by:** @dev-marc
- **Approval date:** 2026-12-24
- **Relevant ADRs:** [ADR 003](../../adr/adr-003-phone-first-storage.md) and
  [ADR 004](../../adr/adr-004-github-pages-project-site.md) (accepted with this intent)

## Problem

The README does not explain why Draf exists, what it does for privacy or that it can make
backups. There is no page for runners and no place to download the app.

## Desired outcome

Anyone can read why Draf was made, understand what it does with their data, and download
and install the app. The README tells the same story and helps developers get started.

## Affected users and systems

- Runners who want to try Draf, and visitors to the repository.
- New: a static website, a GitHub Actions workflow and GitHub Releases.
- The app, web app and API do not change.

## Decisions

### Audience and story

- The site is open to everyone. Draf is presented as a personal project without promised
  support.
- The owner approved this story, told in the first person: "A run shows where you live,
  when you leave home and which route you take. Most running apps want an account and store
  that on their servers. I wanted an app that simply records my run and leaves it on my
  phone. So I made Draf: no account, no ads, no tracking. Your runs are yours."
- The text says that the source code is public and does not use the term "open source".

### Website

- English only, at `/draf/`. A Dutch version comes later, as its own change.
- The page and README do not mention the language of the app. The owner is making English
  its default language, in a separate change.
- One scrolling page: opening, why, what it does, privacy, download, footer.
- One sentence says that later online features are planned, optional and off by default.
- The site and README do not say that the app has no internet access or no map. The owner is
  changing both.
- The recording, activity list and backup screens are recreated in HTML and CSS with
  made-up data, and a caption says so. Their text is in English.
- Dark only, like the app. It works on phones and computers.
- Plain HTML and CSS in `src/site/`. No framework, build step, packages, cookies,
  analytics or content from other parties. The fonts are served by the site itself, with
  their licences.

### Downloads

- The button downloads `draf.apk` from the latest GitHub release. The owner builds
  it from `main` and publishes it.
- The first public release is the first version with English as its default language, not the
  Dutch `v1.1.0`. The site goes live after that release, so it shows the app that visitors
  get.
- Each release has the APK and its SHA-256 checksum. The site shows the fingerprint of the
  signing key.
- The Android build guide gets the release steps.

### README

- In English, and led by the Android app: why, what it does, privacy, download.
- Separates what works today from what is planned.
- Describes the web app and API as local development tools for testing GPX files.
- Keeps the build instructions and documentation links.

### Costs and dependencies

- No costs and no new packages. The workflow uses GitHub's own Pages actions.

## Exclusions

- A Dutch version of the site.
- Changes to the app, including making English its default language.
- A licence, a custom domain, Google Play or other app stores.
- Building or signing the APK in GitHub Actions.
- The online features of ADR 003.

## Mockups

[The page](designs/index.html). The download button does not work until the first release
exists.

## Acceptance criteria

1. The page matches the mockup and is fully in English.
2. The page loads nothing from other hosts, sets no cookies and contains no scripts.
3. There is no sideways scrolling at 320 pixels wide. Everything works with a keyboard, and
   text contrast meets WCAG AA.
4. Every claim about the app matches its code and build checks, including permissions,
   backup encryption and supported phones.
5. The recreated screens use the app's colours, fonts and English
   texts, and only made-up data. If the English app is not finished yet, they are compared
   with a translation and checked again before the site goes live.
6. The download button points to `draf.apk` in the latest release, and the fingerprint on
   the site equals `docker/android-build/signing-certificate.sha256`.
7. The workflow publishes only `src/site/`, only from `main`, with only the permissions it
   needs.
8. The README matches the site and the code, and all its links work.
9. The pull request lists the owner's steps before merging: publish the first
   release with English as default, then enable GitHub Pages.

## Risks

- **Google's developer verification.** Google has announced that from 2027 it will restrict
  installing apps from unverified developers on certified Android phones worldwide. An
  "advanced" way to install them should remain. The installation steps may then need to
  change, or the owner may want to register as a developer. That is a later decision.
- **The privacy text can become outdated.** It is worded so that it stays true if internet
  access or a map is added: it does not say that nothing else leaves the phone. Still check
  it, and the example screens, with such a change. Loading map tiles, for example, shows the
  map provider which area someone views, and the site should then say so.

## Open questions

None.
