# Draf

Draf is a running-activity application with a Dutch-first interface. The
Android app records GPS runs and shares them as GPX files; the local web
application provides GPX analysis and activity views.

## Components

- **Android app:** React Native/Expo recorder in [`src/app/`](src/app/).
- **Web app:** React and Vite interface in [`src/web/`](src/web/).
- **API:** .NET 10 Azure Functions application in
  [`src/functions/Draf.Api/`](src/functions/Draf.Api/).
- **Processing:** GPX parsing and run analysis in
  [`src/functions/Draf.Processing/`](src/functions/Draf.Processing/).
- **Local stack:** Docker Compose configuration for the web app and API.

## Run locally

From the repository root:

```sh
docker compose up --build
```

- Web: http://127.0.0.1:5173
- API: http://127.0.0.1:7071

Stop the stack with `Ctrl+C`, then run `docker compose down`.

## Build Android

See the [Android app guide](src/app/README.md) for development commands and
the [Docker Android build guide](docker/android-build/README.md) for creating
and signing an APK.

## Documentation

- [Architecture proposal](.docs/designs/system-design.md)
- [ADR 001: Azure Storage persistence](.docs/adr/adr-001-azure-storage-persistence.md)
- [Development workflow](.docs/designs/development-workflow.md): how a change gets
  from idea to `main`, in diagrams
- [Web development](src/web/README.md)
- [Android development](src/app/README.md)
- [Android Docker build](docker/android-build/README.md)
