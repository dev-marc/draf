# Draf

Draf is a running-activity application, for now in English only. The Android app
records GPS runs, shows their statistics and shares them as GPX files. The local web
page tests a GPX file in the browser.

**[Website](https://dev-marc.github.io/draf/)** ·
**[Download for Android](https://dev-marc.github.io/draf/#download)** ·
[All releases](https://github.com/dev-marc/draf/releases)

- **Android app:** React Native/Expo recorder in [`src/app/`](src/app/).
- **Web app:** React and Vite interface in [`src/web/`](src/web/).
- **Run analysis:** shared by the app and the web page, in
  [`src/app/src/core/analysis/`](src/app/src/core/analysis/).
- **API:** empty .NET 10 Azure Functions project in
  [`src/functions/Draf.Api/`](src/functions/Draf.Api/), for later online features.
- **Local stack:** Docker Compose configuration for the web page.

A run shows where you live, when you leave home and which route you take. Most running apps
want an account and store that on their servers.

I wanted an app that simply records my run and leaves it on my phone. So I made Draf: no
account, no ads, no tracking. Your runs are yours.

## What it does

- **Records your run** with GPS: time, distance and route, also with the screen off.
- **Shares a run** as a GPX file for another app or your computer.
- **Backs up all runs** in one encrypted zip file that you keep wherever you like, and
  restores them with your backup password.

## Privacy

- Draf does not ask for your name or email address, and does not record how you use the app.
- Your runs are on your phone. You decide whether to share a run or make a backup.
- A backup is encrypted. A GPX file is not: anyone who has it can see your route.

Online features, such as a cloud backup, are planned but not built. They will be optional
and off by default. [ADR 003](.docs/adr/adr-003-phone-first-storage.md) describes that
direction.

## Install

Draf works on Android 7.0 or newer with a 64-bit ARM processor. It is not in Google Play.
The [installation page](https://dev-marc.github.io/draf/install.html) has the download and
the steps, also for Samsung phones. The [website](https://dev-marc.github.io/draf/#download)
explains how to check the file.

> [!WARNING]
> Your runs are only on your phone. If you uninstall Draf without a backup, you lose them.

Draf is a personal project. Use it as it is; I do not promise support.

## Development

| Part | What it is |
|---|---|
| [`src/app/`](src/app/README.md) | The Android app, in React Native and Expo |
| [`src/site/`](src/site/) | The project website, in plain HTML and CSS |
| [`src/web/`](src/web/README.md) | A local page for testing GPX files, in React and Vite. Runners do not need it |
| [`src/functions/`](src/functions/) | The .NET 10 API and GPX analysis behind that local page |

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
