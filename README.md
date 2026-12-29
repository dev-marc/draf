# Draf

[![Publish Android App to Project Website/Google Play Store (closed test)](https://github.com/dev-marc/draf/actions/workflows/publish-android-app.yml/badge.svg?branch=main)](https://github.com/dev-marc/draf/actions/workflows/publish-android-app.yml)
[![Security Scan Code](https://github.com/dev-marc/draf/actions/workflows/security-scan-code.yml/badge.svg?branch=main)](https://github.com/dev-marc/draf/actions/workflows/security-scan-code.yml)
[![Security Scan Packages](https://github.com/dev-marc/draf/actions/workflows/security-scan-packages.yml/badge.svg?branch=main)](https://github.com/dev-marc/draf/releases/latest)

[![Google Play closed test](https://draf.run/badges/closed-test.svg)](https://play.google.com/apps/testing/run.draf.app)
![Google Play production](https://draf.run/badges/production.svg)

Draf is a privacy-first activity tracker. It records road running, trailrunning, bootcamp, walking,
cycling, mountainbiking and outdoor swimming with GPS on an Android phone and keeps it there. This page is about the code. What the
app does, how it handles your data and how to install it are on the website, in
[English](https://draf.run/) and [Dutch](https://draf.run/nl/).

**[Install Draf](https://draf.run/install.html)** ·
[All releases](https://github.com/dev-marc/draf/releases)

## Types of activity

| Type | Standing still below | GPS error above | Unit | Split |
|---|---|---|---|---|
| Road running | 1.8 km/h | 36 km/h | min/km | 1 km |
| Trailrunning | 1.8 km/h | 36 km/h | min/km | 1 km |
| Bootcamp | 1.8 km/h | 36 km/h | min/km | 1 km |
| Walking | 1.8 km/h | 36 km/h | min/km | 1 km |
| Cycling | 1.8 km/h | 100 km/h | km/h | 1 km |
| Mountainbiking | 1.8 km/h | 100 km/h | km/h | 1 km |
| Outdoor swimming | 0.9 km/h | 10 km/h | min/100 m | 500 m |

Standing still does not count as moving time, and a GPS error does not count as distance. Every type shows its distance
in kilometres. The values are in [`activityType.ts`](src/app/src/core/activityType.ts).

## Parts

| Part | What it is |
|---|---|
| [`src/app/`](src/app/README.md) | The Android app, in React Native and Expo |
| [`src/app/src/core/analysis/`](src/app/src/core/analysis/) | The analysis of activities in TypeScript, shared by the app and the web pages |
| [`src/web/`](src/web/README.md) | In React and Vite: a test dashboard for GPX files, and the pages of shared activities on `share.draf.run` |
| [`src/functions/`](src/functions/README.md) | The .NET 10 API on Azure Functions that keeps shared activities and encrypted cloud backups |
| [`src/store/`](src/store/) | The page of Draf in Google Play: images, texts and release notes, in English and Dutch |
| [`src/site/`](src/site/) | The website `draf.run`, in plain HTML and CSS, in English and Dutch |
| [`infra/`](infra/README.md) | The Azure template, and how to set it up |

The test dashboard runs only on your own computer. Later, it is also for managing the platform and for
debugging activities that people choose to send. It never gives access to other activities.

## Security checks

- **Security Scan Code:** CodeQL checks the code of Draf for common mistakes.
- **Security Scan Packages:** OSV-Scanner checks the packages in the app for known vulnerabilities, before
  each release and every week.
- **What is in the app:** every [release](https://github.com/dev-marc/draf/releases) from now on
  has the full list (SBOM), and a signed statement that GitHub built the APK from this code.

A serious finding stops a new release, and the badge of that check at the top turns red. The runs of
[Security Scan Code](https://github.com/dev-marc/draf/actions/workflows/security-scan-code.yml) and
[Security Scan Packages](https://github.com/dev-marc/draf/actions/workflows/security-scan-packages.yml) show the latest
results; sign in to GitHub to read their logs. The checks find known problems; they cannot
prove that there are none.
[ADR 006](.docs/adr/adr-006-security-checks-gate-releases.md) has the exact rules.

To check that GitHub built an APK from this code, use the GitHub command line tool:

```sh
gh attestation verify draf-<version>.apk -R dev-marc/draf
```

Found a problem? See the [security policy](SECURITY.md).

## Development

**Android app:** see the [app guide](src/app/README.md) for development, and the
[build guide](docker/android-build/README.md) for building, signing and releasing the app, also for Google Play.

**Releases:** merging a change to the app publishes a new version by itself. Every pull
request that changes the app has an APK to test. Versions count on by themselves: `1.2.0`, `1.2.1` and so
on. For a larger step, change `SERIES` in [`scripts/version.mjs`](scripts/version.mjs).

**Website:** open `src/site/index.html` or `src/site/nl/index.html` in a browser. Texts such as `{{VERSION}}` are
filled in from the latest release when the site is published. Check it with
`node --test scripts/site.test.mjs`, which also compares the two languages. Changes on `main` are published automatically.

**Test dashboard and API:** run this in the repository root:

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
