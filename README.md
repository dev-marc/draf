# Draf

[![Own code](https://github.com/dev-marc/draf/actions/workflows/own-code.yml/badge.svg?branch=main)](https://github.com/dev-marc/draf/actions/workflows/own-code.yml)
[![Packages](https://github.com/dev-marc/draf/actions/workflows/packages.yml/badge.svg?branch=main)](https://github.com/dev-marc/draf/releases/latest)

Draf is a running-activity application, for now in English only. The Android app
records GPS runs, shows their statistics and shares them with a link or as GPX files. The local
web page tests a GPX file in the browser.

**[Website](https://draf.run/)** ·
**[Download for Android](https://draf.run/#download)** ·
[All releases](https://github.com/dev-marc/draf/releases)

- **Android app:** React Native/Expo recorder in [`src/app/`](src/app/).
- **Web app:** React and Vite pages in [`src/web/`](src/web/): shared runs and the GPX test page.
- **Run analysis:** shared by the app and the web page, in
  [`src/app/src/core/analysis/`](src/app/src/core/analysis/).
- **API:** .NET 10 Azure Functions project for shared runs, in
  [`src/functions/`](src/functions/README.md).
- **Azure:** template and guide in [`infra/`](infra/README.md).
- **Local stack:** Docker Compose configuration for the web pages and the API.

A run shows where you live, when you leave home and which route you take. Most running apps
want an account and store that on their servers.

I wanted an app that simply records my run and leaves it on my phone. So I made Draf: no
account, no ads, no tracking. Your runs are yours.

## What it does

- **Records your run** with GPS: time, distance and route, also with the screen off.
- **Shares a run** with a link that works for 7 days, or as a GPX file for another app or your
  computer.
- **Backs up all runs** in one encrypted zip file that you keep wherever you like, and
  restores them with your backup password.

## Privacy

- Draf does not ask for your name or email address, and does not record how you use the app.
- Your runs are on your phone. You decide whether to share a run or make a backup.
- A run that you share with a link is encrypted on your phone and stored online for 7 days. The key is
  only in the link, so I cannot read it. Anyone who has the link can see the run. Draf hides the start
  and finish unless you turn that off. [More about shared runs](https://share.draf.run/privacy.html)
- A backup is encrypted. A GPX file is not: anyone who has it can see your route.
- Draf loads the map from OpenStreetMap only after you allow it. OpenStreetMap can then see
  your IP address and which area you view. The page of a shared run always loads it.

Other online features, such as a cloud backup, are planned but not built. They will be optional
and off by default. [ADR 003](.docs/adr/adr-003-phone-first-storage.md) describes that
direction.

## Security checks

- **Own code:** CodeQL checks the code of Draf for common mistakes.
- **Packages:** OSV-Scanner checks the packages in the app for known vulnerabilities, before
  each release and every week.
- **What is in the app:** every [release](https://github.com/dev-marc/draf/releases) from now on
  has the full list (SBOM), and a signed statement that GitHub built the APK from this code.

A serious finding stops a new release, and the badge at the top turns red. The runs of
[Own code](https://github.com/dev-marc/draf/actions/workflows/own-code.yml) and
[Packages](https://github.com/dev-marc/draf/actions/workflows/packages.yml) show the latest
results; sign in to GitHub to read their logs. The checks find known problems; they cannot
prove that there are none.
[ADR 006](.docs/adr/adr-006-security-checks-gate-releases.md) has the exact rules.

To check that GitHub built an APK from this code, use the GitHub command line tool:

```sh
gh attestation verify draf-<version>.apk -R dev-marc/draf
```

Found a problem? See the [security policy](SECURITY.md).

## Install

Draf works on Android 7.0 or newer with a 64-bit ARM processor. It is not in Google Play.
The [installation page](https://draf.run/install.html) has the download and
the steps, also for Samsung phones. The [website](https://draf.run/#download)
explains how to check the file.

> [!WARNING]
> Your runs are only on your phone. If you uninstall Draf without a backup, you lose them.

Draf is a personal project. Use it as it is; I do not promise support.

## Development

| Part | What it is |
|---|---|
| [`src/app/`](src/app/README.md) | The Android app, in React Native and Expo |
| [`src/site/`](src/site/) | The project website, in plain HTML and CSS |
| [`src/web/`](src/web/README.md) | The page of a shared run, and a local page for testing GPX files, in React and Vite |
| [`src/functions/`](src/functions/README.md) | The .NET 10 API that keeps shared runs |
| [`infra/`](infra/README.md) | The Azure template, and how to set it up |

**Android app:** see the [app guide](src/app/README.md) for development, and the
[build guide](docker/android-build/README.md) for building, signing and releasing the APK.

**Releases:** merging a change to the app publishes a new version by itself. Every pull
request that changes the app has an APK to test.

**Project website:** open `src/site/index.html` in a browser. Texts such as `{{VERSION}}` are
filled in from the latest release when the site is published. Check it with
`node --test scripts/site.test.mjs`. Changes on `main` are published automatically.

**GPX test page and API:** run this in the repository root:

```sh
docker compose up --build
```

Then open http://127.0.0.1:5173.

Stop the stack with `Ctrl+C`, then run `docker compose down`.

## Documentation

- [System design](.docs/designs/system-design.md): the target design and what is built today
- [Architecture decisions](.docs/adr/)
- [Development workflow](.docs/designs/development-workflow.md): how a change gets from idea
  to `main`, in diagrams
