# Plan: Version 1.2

- **Intent:** [intent-023](intent.md)
- **Date:** 2026-12-27
- **Pull request:** [dev-marc/draf#24](https://github.com/dev-marc/draf/pull/24)
- **Check:** reviewer and tester. It has new features and touches stored runs, privacy and signing.

## Affected parts

| Part | Change |
|---|---|
| `src/app/src/core/runName.ts` | New: the name from Draf, and cleaning a name that the runner typed |
| `src/app/src/data/sqlRunStore.ts` | Schema 6: a chosen name for each run. Settings for the choices when sharing |
| `src/app/src/core/{backup,gpx}.ts`, `core/cloud/` | The name in exports, GPX and the cloud backup, with a new upload after a change |
| `src/app/src/core/sharing/` | The eight choices, the shape without coordinates, and version 2 of the shared data |
| `src/app/src/core/shareImage.ts` | The layout of 1080 × 1350 |
| `src/app/src/ui/` | Titles without Back, names, pace, the map switch, the share panel, the image and the onboarding step |
| `src/web/share/` | Shows version 1 and 2; the privacy page forwards |
| `src/site/` | Homepage, installation page, privacy page, flags and previews |
| `docker/android-build/`, `.github/workflows/android.yml` | The AAB: build, sign, check and release |
| `.docs/designs/style-guide.html` | Draf instead of Run Club Zundert |
| `scripts/version.mjs` | Series 1.2 |

## Steps

1. Names, storage and backups, with tests.
2. Sharing: choices, shared data and image.
3. The screens of the app.
4. The page of shared runs, the website and the style guide.
5. The AAB, the build guide and the version.
6. Run everything, make screenshots, and have both agents check the work.

## Choices

- **The name from Draf** follows from the id of the run and the local start hour. The id is random and is in every backup, so the
  name is the same on another phone and nothing needs to be stored.
- **A changed name in the cloud backup:** the API never replaces a file, and does not change. The app therefore deletes the file and
  uploads it again. Until that upload is done, the run is only on the phone, and it counts as waiting.
- **The shape** is resampled at equal distances. One point each second would give away the time, and with it the scale. For the same
  reason, the route on the map and the charts in the link always have equal distances, and a standstill in the pace chart is cut off at
  the edge of the chart.
- **Splits hold moving time.** With only "Total time" on, they still show it. The intent asks for this: splits need one of the two time switches.
- **Checking the AAB:** its manifest is converted with `aapt2` and then goes through the same checks as that of the APK. This needs no extra tool.

## Risks

- Something that is off still ends up in the link. Tests go through every switch and look at the decrypted data.
- The migration loses something. A test updates a database of 1.1.
- The new page must show links from 1.1. A test opens one with the old format.
- Google can refuse the AAB for a reason that the checks here do not know. Only an upload by the owner shows that.

## Test result

All checks pass: app 449 Vitest and 268 Jest tests, web 129, scripts 43. The reviewer and the tester approved, each after one fix
round: the link gave away the total time, and the map switch of a visit was lost after the share screen. The build of the AAB runs in
the pull request. Checks on a phone and the upload to the Play Console are for the owner.
