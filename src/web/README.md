# GPX test page

Shows the statistics of a GPX file. The file is processed in the browser: it is not sent
or stored. Only the map images come from the internet, from OpenStreetMap.

From the repository root:

```sh
docker compose up --build
```

Open http://127.0.0.1:5173. The port listens on loopback only. Stop with Ctrl+C, then run
`docker compose down` to remove the container and network.

## Development

In this folder: `npm ci`, then `npm run dev`, `npm test` or `npm run typecheck`.

- The run analysis is in [`src/app/src/core/analysis/`](../app/src/core/analysis/) and shared
  with the Android app. Reading GPX files is in `src/lib/gpx.ts`.
- The page is in English. All text is in `src/locales/`, in English and Dutch.
- A file of the maximum size, 20 MB, holds about two days of running. The page then stops
  responding for a few seconds; a normal run takes less than half a second.
