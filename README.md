# Draf

[![Publish Play Store (alpha)](https://github.com/dev-marc/draf/actions/workflows/publish-play-store-alpha.yml/badge.svg?branch=main)](https://github.com/dev-marc/draf/actions/workflows/publish-play-store-alpha.yml)
[![Publish Cloud API](https://github.com/dev-marc/draf/actions/workflows/publish-cloud-api.yml/badge.svg?branch=main)](https://github.com/dev-marc/draf/actions/workflows/publish-cloud-api.yml)
[![Publish Project Website](https://github.com/dev-marc/draf/actions/workflows/publish-project-website.yml/badge.svg?branch=main)](https://github.com/dev-marc/draf/actions/workflows/publish-project-website.yml)

[![Security Scan Code](https://github.com/dev-marc/draf/actions/workflows/security-scan-code.yml/badge.svg?branch=main)](https://github.com/dev-marc/draf/actions/workflows/security-scan-code.yml)
[![Security Scan Packages](https://github.com/dev-marc/draf/actions/workflows/security-scan-packages.yml/badge.svg?branch=main)](https://github.com/dev-marc/draf/releases/latest)

Draf is a privacy-first activity tracker. It records road running, trailrunning, bootcamp, walking,
cycling, mountainbiking, outdoor swimming and any other activity with GPS on an Android phone and keeps it there. This page is about the code. What the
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
| Other | 1.8 km/h | 100 km/h | km/h | 1 km |

Standing still does not count as moving time, and a GPS error does not count as distance. Every type shows its distance
in kilometres. The values are in [`activityType.ts`](src/app/src/core/activityType.ts).

## Parts

| Part | What it is |
|---|---|
| [`src/app/`](src/app/README.md) | The Android app, in React Native and Expo |
| [`src/app/src/core/analysis/`](src/app/src/core/analysis/) | The analysis of activities in TypeScript, shared by the app and the test dashboard |
| [`src/web/`](src/web/README.md) | A test dashboard for GPX files, in React and Vite. It runs only on your own computer |
| [`src/functions/`](src/functions/README.md) | The Cloud API on `cloud.draf.run`, in .NET 10 on Azure Functions. It keeps the encrypted cloud backups |
| [`src/cloud/`](src/cloud/) | What Azure needs around the Cloud API: security headers, and a page that leads to `draf.run` |
| [`src/store/`](src/store/) | The page of Draf in Google Play: texts, release notes, icon and banner, in English and Dutch |
| [`src/store-images/`](src/store-images/) | The phone screens for Google Play, as HTML |
| [`src/site/`](src/site/) | The Project Website `draf.run`, in plain HTML and CSS, in English and Dutch |
| [`infra/`](infra/README.md) | The Azure template, and how to set it up |

Later, the test dashboard is also for managing the platform and for debugging activities that people choose to send. It never gives access to other activities.

## Security checks

- **Security Scan Code:** CodeQL checks the code of Draf for common mistakes.
- **Security Scan Packages:** OSV-Scanner checks the packages in the app and the Cloud API for known vulnerabilities, in every
  pull request, before each release and every week.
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

**Watch app:** the app for Wear OS is in `src/watch/` and is not published yet. The [build guide](docker/android-build/README.md#the-watch-app) tells
how to build it and to put it on a watch.

**Branches:** each version has its own branch, such as `v1.4.0/main`. Features branch from it as `v1.4.0/<feature>` and go back
to it with a pull request. Merging `v1.4.0/main` to `main` publishes version 1.4.0. Only documentation and the Project Website may go
straight to `main`. [ADR 016](.docs/adr/adr-016-one-branch-per-version.md) has the reasons.

**Project Website:** open `src/site/index.html` or `src/site/nl/index.html` in a browser. Texts such as `{{VERSION}}` are
filled in from the latest release when the site is published. Check it with
`node --test scripts/site.test.mjs`, which also compares the two languages.

**Test dashboard:** run this in the repository root:

```sh
docker compose up --build
```

Then open http://127.0.0.1:5173.

Stop the stack with `Ctrl+C`, then run `docker compose down`. The [guide of the Cloud API](src/functions/README.md) tells how to run that.

## Workflows

Nothing is published until a pull request to `main` is merged.

| Workflow | When | What it does |
|---|---|---|
| **Build Android App** | Pull request to a version branch or to `main` | Runs the unit tests and builds "Draf PR", a test app next to the real Draf, for a phone and for a watch |
| **Build Play Store Assets** | Pull request to a version branch or to `main` | Draws the store images, checks them and the texts, and shows what changes |
| **Build Cloud API** | Pull request to a version branch or to `main` | Tests and builds the API |
| **Test Project Website** | Every pull request | Tests the pages |
| **Security Scan Code** | Every pull request, every merge to `main`, weekly | Checks the code of Draf |
| **Security Scan Packages** | Every pull request, every merge to `main`, weekly | Checks packages from others, and tests the scripts |
| **Integration Test Cloud API** | While the pull request to `main` is open | Makes, fills, restores and deletes a backup with simulated storage, and tries the version in Azure |
| **Publish Play Store (alpha)** | After merging a version to `main` | Builds and signs the app, makes the GitHub release, and sends the app and the changed store texts and images to Google |
| **Publish Cloud API** | After merging a version to `main` | Publishes the API, and checks that it answers |
| **Publish Project Website** | After merging a version to `main`, once the GitHub release is there. Also after merging changes of the website to `main` | Publishes the website |

A pull request with only documentation or changes of the Project Website skips the workflows for the app, the store and the API. The three
publishing workflows can also be started by hand on `main`, for example after a failure.

## Deployments

| Deployment | When | Where |
|---|---|---|
| **Google Play Store** | After merging a version to `main` | The closed test (alpha) and the store page. The owner moves a version to production in the Play Console |
| **Project Website** | After merging a version, or changes of the website, to `main` | [draf.run](https://draf.run/) |
| **Cloud API** | After merging a version to `main` | `cloud.draf.run` |

## Documentation

- [System design](.docs/designs/system-design.md): the target design and what is built today
- [Architecture decisions](.docs/adr/)
- [Development workflow](.docs/designs/development-workflow.md): how a change gets from idea
  to `main`, in diagrams
