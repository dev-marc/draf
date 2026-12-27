# Plan: Version 1.1

- **Intent:** [intent-022](intent.md)
- **Date:** 2026-12-27
- **Pull request:** [dev-marc/draf#23](https://github.com/dev-marc/draf/pull/23)
- **Check:** reviewer and tester. It has new features and touches GPS recording, stored runs, privacy and security.

## Affected parts

| Part | Change |
|---|---|
| `src/functions/` | New: `/api/backups`, with its own store, limits, switch and clean-up |
| `infra/` | A container `backups`, the settings of the backup and the steps in the guide |
| `src/app/src/core/cloud/` | New: keys from the password, and the backup itself: upload, delete, restore, renew, turn off |
| `src/app/src/platform/cloud.ts` | New: the server, encryption and protected storage behind it |
| `src/app/src/data/sqlRunStore.ts` | Schema 5: which runs are in the cloud backup, and which must still be deleted there |
| `src/app/src/core/months.ts` | New: totals per month |
| `src/app/src/core/shareImage.ts`, `src/app/src/platform/shareImage.ts` | New: the layout and the map of the image, and the PNG |
| `src/app/src/ui/` | New screens for cloud backup, statistics, ready to start and the image. Changed: top bar, settings, share screen, reminder and deleting |
| `src/app/src/platform/locationSource.ts` | Searching for GPS before the start, without a session or notification |
| `src/site/`, `src/web/share/` | Features, roadmap and privacy page |
| `scripts/version.mjs` | Series 1.1 |

## Steps

1. The API and the Azure template.
2. Cloud backup in the app.
3. Go and Start, monthly statistics and the share image.
4. Website, privacy page and documentation.
5. Test everything, build the APK, and have both agents check the work.

## Choices

- **Keys:** HMAC-SHA256 with the password as key and a fixed label for each value. The password has 125 random bits, so it needs
  no slow key derivation.
- **Files never change.** A file is uploaded once under a name that follows from the run. If it exists, that counts as
  uploaded, so a lost answer does no harm.
- **Size limit of a backup:** checked after writing, and the file is removed again if it does not fit. So it also holds for uploads
  at the same time.
- **A run that is too large** can never be uploaded. The page says so and advises an export, and it does not count as waiting.
- **Turned-off backups** keep a marker with the hash of the access key and the date. Expired backups are removed completely.
- **Clean-up** claims the day with a counter that storage itself limits to one. If its time is up, it gives the day back, so that a
  later request continues.
- **Map of the image:** the app chooses the centre and zoom, and draws the route itself. The map library makes the
  background. It does not report failures, so the app watches its log for tiles that fail and stops waiting after 30 seconds.
- **`Later` of the export reminder** disappears, with its stored date. An old value in the database is ignored.

## Risks

- **Clean-up that deletes too much.** It only deletes after changing the state of the backup, and storage refuses that change
  if the app made contact in the meantime. Tests cover active backups.
- **A backup that comes back** after it was turned off on another phone. The marker prevents that.
- **GPS that stays on** after leaving the screen before Start. Tests cover every way out.
- **The share image on a real phone.** There is no emulator on this computer. The build proves that it compiles; the pull
  request has steps to check the result.

## Verification

- `src/functions`: `dotnet run --project Draf.Api.Tests`, with Azurite
- `src/app`: `npm run typecheck`, `npm run test:unit`, `npm run test:ui`
- `src/web`: `npm run typecheck`, `npm test`, `npm run build:share`
- Root: `node --test scripts/*.test.mjs`, `docker compose --profile share up --build` with `scripts/check-share.mjs`, and
  `scripts/build-android.ps1`

## Test result (2026-12-27)

All checks pass: 379 logic and storage tests, 251 interface tests, 53 API tests, 123 tests of the web pages and 39 of the
website, versions and scripts. The check of sharing and backup against the API in Docker passes, and the signed APK builds.

Both agents first rejected the change. A deleted activity came back when the password was entered again, the image ended
in an error when the runner left Draf at the wrong moment, and four behaviours had no test. The owner confirmed the
direction of swiping. After one fix for all of this, both approved.

Not tested: the app on a phone, and the Azure template. The pull request has the steps.
