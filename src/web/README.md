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

## Shared runs

[`share/`](share/) has the two pages of `share.draf.run`: a shared run and the privacy text. They use the
map and charts of the GPX test page. The API is in [`src/functions/`](../functions/README.md), and
[`infra/`](../../infra/README.md) describes Azure.

To try everything on this computer, with a storage emulator instead of Azure:

```sh
docker compose --profile share up --build
node scripts/check-share.mjs http://127.0.0.1:5174
```

The app always uses `share.draf.run`, so it cannot share to this local copy. For changes to the page,
`npm run dev:share` is faster. `npm run build:share` makes the files for Azure. The security headers are in
`share/public/staticwebapp.config.json`; the local copy uses them too.

Chat apps show `share/public/preview.png` with every shared link. To change it, edit `share/preview.html` and
make a new screenshot in this folder, with full paths:

```sh
chrome --headless=new --allow-file-access-from-files --hide-scrollbars --window-size=1200,630 --screenshot=<path>/share/public/preview.png file:///<path>/share/preview.html
```
