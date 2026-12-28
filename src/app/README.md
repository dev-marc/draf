# Draf for Android

Records an activity with GPS: running, bootcamp, walking, cycling or swimming outdoors. The code calls every activity a run. The app shows the statistics, charts and route, shares it with a link or as a GPX file, and exports and restores all runs, with or without a password. The build contract is [`.docs/designs/android-app-v1.md`](../../.docs/designs/android-app-v1.md).

## Commands

| Command | What it does |
|---|---|
| `npm ci` | Install the packages |
| `npm run typecheck` | Check the types |
| `npm test` | Vitest for `src/core` and `src/data`, then Jest for the interface |
| `npm run prebuild` | Generate `android/` to inspect it; it is never edited or committed |

GitHub builds an APK for every pull request and release. To build one on a PC, or to release, see the [build guide](../../docker/android-build/README.md).

## Layout

- `src/core`, `src/data`: rules, GPX and SQLite storage. No React Native or Expo imports.
- `src/core/analysis`: the run analysis, also used by the pages in `src/web/`. No packages.
- `src/core/sharing`: trimming, the shared data and the link, also used by the page of a shared activity. A change of the shared data that an older page cannot leave out needs a new version number in `payload.ts`, and the page must still open links of the last 7 days.
- `src/core/activityType.ts`: the types of activity, each with its fastest and slowest speed, unit and split length. A stored type never gets another name.
- `src/core/live.ts`: what the recording screen shows besides the totals: current pace, position, direction and the line on the map. It is never stored.
- `src/core/cloud`: the encrypted cloud backup. Never change how `keys.ts` derives a value: existing backups could no longer be opened.
- `src/platform`: everything that touches native modules.
- `src/ui`, `src/App.tsx`: the screen. All text is in `src/locales/`, in English and Dutch. The app follows the phone until the runner chooses a language in the settings.
- `app.config.ts`, `plugins/`: Android settings and permissions.

## Good to know

- `expo-location` is pinned to an exact version, because `expo-location/next` is a beta API. Only `src/platform/locationSource.ts` uses it for recording.
- The app has network access for three things. Map images come from OpenStreetMap, after the runner allowed them: only `src/platform/mapTiles.ts` does this, and it is loaded only then. Runs shared with a link go to `share.draf.run`, encrypted: only `src/platform/sharing.ts` does this. The encrypted cloud backup goes there too, after the runner turned it on: only `src/platform/cloud.ts` does this.
- Do not edit version numbers. `src/version.ts` holds the values of a local build; the build replaces them. Android refuses to go back to a lower build number.
- Uninstalling the app deletes the runs on the phone. They only come back from the encrypted cloud backup or an export.
- Deleting an activity is final. It also leaves the cloud backup. Only restoring an export that contains it brings it back.
- An export is a zip, with a password unless the runner turns that off, that opens in 7-Zip. The code still calls it a backup. Its format is described in the build contract, section 5.
