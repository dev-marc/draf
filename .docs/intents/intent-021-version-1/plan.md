# Plan: Version 1.0

- **Intent:** [intent-021](intent.md)
- **Date:** 2026-12-26
- **Pull request:** [dev-marc/draf#22](https://github.com/dev-marc/draf/pull/22)
- **Check:** reviewer and tester. It touches GPS recording, stored runs and privacy.

## Affected parts

| Part | Change |
|---|---|
| `scripts/version.mjs`, `docker/android-build/` | Versions with three parts, counting on from `1.0.0` |
| `src/site/`, `scripts/build-site.mjs` | Dutch pages, features, roadmap and call for testers |
| `.github/ISSUE_TEMPLATE/tester-report.yml` | New: the form for testers |
| `src/app/src/platform/language.ts` | New: the language of the phone or the choice of the runner |
| `src/app/src/ui/` | New: `TopBar`, `Icon`, `SettingsScreen` and `ShareLink`. Changed: the export page, onboarding, sharing and stopping |
| `src/app/src/core/backup.ts`, `src/app/src/platform/backupFiles.ts` | Exports without a password, and no folder |
| `src/app/src/core/controller.ts`, `src/app/src/platform/locationSource.ts` | Distance and time in the notification |
| `src/web/share/` | The language of the browser |
| `README.md`, `.docs/designs/` | As decided |

## Steps

1. Version numbers and the website.
2. The app: language, settings and Go; export, onboarding and the window for a link; the notification.
3. The pages of shared runs, the README and the documentation.
4. Test everything, compare the screens with the mockups, and have both agents check the work.

## Choices

- **Language of the phone:** React Native already reads it when the app starts, so no package is needed.
- **Settings as numbers:** the language and the password switch fit in the existing table `settings`. The schema
  version stays the same.
- **Exports without a password:** the zip package that Draf already uses can make and read them.
- **Notification:** updates come with new positions and not from a timer, because timers may stand still with
  the screen off.

## Risks

- **An update of the notification after stopping** could start the service again. Pausing and stopping first
  wait for an update that is still busy, and later ones are ignored. Tests cover a slow Android.
- **A readable export left in temporary files.** It stays in the work folder until it is shared, and goes back
  there if sharing fails. Closing, leaving
  the page and the next start all empty that folder.
- **Old backups.** The names inside the zip do not change, so files of 0.7 can still be restored.

## Verification

- `src/app`: `npm run typecheck`, `npm run test:unit`, `npm run test:ui`
- `src/web`: `npm run typecheck`, `npm test`, `npm run build:share`
- Root: `node --test scripts/*.test.mjs`

## Test result (2026-12-26)

All checks pass: 318 logic and storage tests, 205 interface tests, 123 tests of the web pages and 39 of the
website, versions and scripts.

The reviewer approved the change, and pointed out that an export without a password could stay in the cache when
sharing failed. The tester found no fault in the app, but rejected two gaps in the tests: an export that fails
halfway, and pausing while Android is slow. After one fix for all of this, the tester approved.

Not tested: the app on a phone. The pull request has the steps.
