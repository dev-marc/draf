# Plan: One run analysis in TypeScript, with statistics in the app

- **Intent:** [intent-009](intent.md)
- **Date:** 2026-12-24
- **Pull request:** [dev-marc/draf#6](https://github.com/dev-marc/draf/pull/6)
- **Check:** reviewer and tester. It is a new feature that touches stored runs and privacy.

## Affected parts

| Part | Change |
|---|---|
| `src/app/src/core/analysis/` | The analysis, chart axes and route shape, shared with the website |
| `src/app/src/core/activity.ts`, `src/app/src/data/sqlRunStore.ts` | Analysed distance, schema version 3, and the map setting |
| `src/app/src/ui/` | Compact list, activity page, charts, route and map |
| `src/app/src/locales/`, `src/web/src/locales/` | English texts next to the Dutch ones |
| `src/app/app.config.ts`, `docker/android-build/sign.sh` | Version 1.2.0 and the network permissions |
| `src/web/` | Reads and analyses GPX files in the browser. No API |
| `src/functions/`, `tests/` | C# analysis, its tests and the endpoint removed; its results saved as reference files |
| Documentation | READMEs, app and system design, agent instructions |

## Steps

1. Test both packages in a real Android build.
2. Save the results of the C# analysis as reference files.
3. Write the TypeScript analysis and compare it with them. Move the GPX test page to it.
4. Build storage, activity page, charts, map and English texts, with tests.
5. Remove the C# analysis in a separate commit and update the documentation.
6. Run all tests, build the APK and have the agents check the work.

## Package test

Passed. Both packages build into a signed release APK. MapLibre also asks for
`ACCESS_WIFI_STATE`; that is blocked. It has not run on a phone yet.

## Test result (2026-12-24)

Type checks, 246 logic and storage tests, 117 interface tests and 95 website tests pass. All
60 reference cases and files give the same results as the C# analysis, also in a real
browser. The reviewer and the tester approved commit `348fd6d` after one fix round; only
documentation changed after that. The signed APK 1.2.0 is built from `348fd6d`: 37.9 MB,
14.0 MB more than 1.1.0, with only the agreed permissions.

A two-hour run is analysed in less than 50 ms on a PC, also without its fast JavaScript
compiler. On the GPX test page, a file of 17 MB makes the page stop responding for about
2 seconds. Not tested on a phone; that is the owner's manual test.

## Risks

- **A map that does not load.** MapLibre reports a failed tile only in its log, and nothing
  at all without a connection. The app reads that log and also waits at most 10 seconds.
  The plain line stays until the map is complete.
- **A run on which the analysis crashes the app.** Each run is marked before it is analysed,
  so it is not tried again at every start.
- **Native map behaviour** is only simulated in the automated tests. The owner's manual test
  covers it.
