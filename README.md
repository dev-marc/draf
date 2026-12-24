# Draf

Draf is a running-activity application, for now in English only. The Android app
records GPS runs, shows their statistics and shares them as GPX files. The local web
page tests a GPX file in the browser.

## Components

- **Android app:** React Native/Expo recorder in [`src/app/`](src/app/).
- **Web app:** React and Vite interface in [`src/web/`](src/web/).
- **Run analysis:** shared by the app and the web page, in
  [`src/app/src/core/analysis/`](src/app/src/core/analysis/).
- **API:** empty .NET 10 Azure Functions project in
  [`src/functions/Draf.Api/`](src/functions/Draf.Api/), for later online features.
- **Local stack:** Docker Compose configuration for the web page.

## Run locally

From the repository root:

```sh
docker compose up --build
```

Then open http://127.0.0.1:5173.

Stop the stack with `Ctrl+C`, then run `docker compose down`.

## Build Android

See the [Android app guide](src/app/README.md) for development commands and
the [Docker Android build guide](docker/android-build/README.md) for creating
and signing an APK.

## Documentation

- [System Design](.docs/designs/system-design.md)
- [Development workflow](.docs/designs/development-workflow.md): how a change gets
  from idea to `main`, in diagrams
- [Web development](src/web/README.md)
- [Android development](src/app/README.md)
- [Android Docker build](docker/android-build/README.md)
