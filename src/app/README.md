# Draf for Android

Records a run with GPS, shows its statistics, charts and route, shares it with a link or as a GPX file, and exports and restores all runs, with or without a password. The build contract is [`.docs/designs/android-app-v1.md`](../../.docs/designs/android-app-v1.md).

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
- `src/core/sharing`: trimming, the shared data and the link, also used by the page of a shared run. A change of the shared data needs a new version number in `payload.ts`, and the page must still open links of the last 7 days.
- `src/platform`: everything that touches native modules.
- `src/ui`, `src/App.tsx`: the screen. All text is in `src/locales/`, in English and Dutch. The app follows the phone until the runner chooses a language in the settings.
- `app.config.ts`, `plugins/`: Android settings and permissions.

## Good to know

- `expo-location` is pinned to an exact version, because `expo-location/next` is a beta API. Only `src/platform/locationSource.ts` uses it for recording.
- The app has network access for two things. Map images come from OpenStreetMap, after the runner allowed them: only `src/ui/RouteMap.tsx` does this, and it is loaded only then. Runs shared with a link go to `share.draf.run`, encrypted: only `src/platform/sharing.ts` does this.
- Do not edit version numbers. `src/version.ts` holds the values of a local build; the build replaces them. Android refuses to go back to a lower build number.
- Runs are only on the phone. Uninstalling the app deletes them, unless there is an export outside the app.
- Deleting an activity is final. Only restoring an export that contains it brings it back.
- An export is a zip, with a password unless the runner turns that off, that opens in 7-Zip. The code still calls it a backup. Its format is described in the build contract, section 5.
