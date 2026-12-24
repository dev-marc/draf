# Draf for Android

Records a run with GPS, shows its statistics, charts and route, shares it as a GPX file, and makes and restores encrypted backups. The build contract is [`.docs/designs/android-app-v1.md`](../../.docs/designs/android-app-v1.md).

## Commands

| Command | What it does |
|---|---|
| `npm ci` | Install the packages |
| `npm run typecheck` | Check the types |
| `npm test` | Vitest for `src/core` and `src/data`, then Jest for the interface |
| `npm run prebuild` | Generate `android/` to inspect it; it is never edited or committed |

Build the APK with `.\scripts\build-android.ps1` in the project folder (see `docker/android-build/README.md`).

## Layout

- `src/core`, `src/data`: rules, GPX and SQLite storage. No React Native or Expo imports.
- `src/core/analysis`: the run analysis, also used by the GPX test page in `src/web/`. No packages.
- `src/platform`: everything that touches native modules.
- `src/ui`, `src/App.tsx`: the screen. All text is in `src/locales/`, in English and Dutch. The app shows English.
- `app.config.ts`, `plugins/`: Android settings and permissions.

## Good to know

- `expo-location` is pinned to an exact version, because `expo-location/next` is a beta API. Only `src/platform/locationSource.ts` uses it for recording.
- The app has network access for one thing: map images from OpenStreetMap, after the runner allowed them. Only `src/ui/RouteMap.tsx` uses it, and it is loaded only then. The tile address is in that file.
- Raise `android.versionCode` in `app.config.ts` and the version in `src/version.ts` for every APK you hand out. Android refuses to go back to a lower one.
- Runs are only on the phone. Uninstalling the app deletes them, unless there is a backup outside the app.
- A backup is a zip with a password that opens in 7-Zip. Its format is described in the build contract, section 5.
