# Plan: Draf on a Wear OS watch

This plan covers step 1 (recording). Steps 2 and 3 get their own part here when they start.

## Step 1: affected parts

- `src/watch/`: a new Gradle project with the watch app. `core/` has the rules and no Android code, `data/` the database, `platform/` GPS and the
  service, and `ui/` the screens.
- `tests/fixtures/synthetic/watch-rules.txt`: made-up recordings with the result after every event, written by the code of the phone app.
  `src/app/tests/core/watchRules.test.ts` checks that it still matches the phone, and the tests of the watch replay it.
- `docker/android-build/build-watch.sh` and `scripts/build-watch.ps1`: test and build it on a PC. `scripts/watch.ps1` installs it over Wi-Fi, and
  judges a recorded run with `scripts/watch-check.mjs`.
- `.github/workflows/build-android-app.yml`: a job that tests and builds the watch app for each pull request.

The phone app does not change.

## Choices

- **Positions:** Android's `GPS_PROVIDER`, once per second. The combined source of Google can use the GPS of a connected phone, and the watch has to
  work on its own.
- **Staying awake:** a foreground service of the type location, with a wake lock while recording. Not while paused.
- **After the app was killed:** the service does not restart by itself. Opening Draf shows the recording as interrupted, as on the phone.
- **Test app:** a build of the type debug, with the ID `run.draf.app.pr` and the public test key of "Draf PR". Being debuggable, its database can be read over
  adb to judge the test run. A published build is never debuggable.
- **Packages in the app:** Kotlin, Compose, Wear Compose Foundation, and AndroidX `activity`, `core`, `wear` and `wear-ongoing`. **Only in tests:** JUnit,
  AndroidX Test and Robolectric. Robolectric runs the real SQLite and draws the screens, because there is no watch emulator here.
- **Permissions:** the two for location, two for the service, notifications and `WAKE_LOCK`. No internet. The touch feedback of Android needs no
  permission to vibrate.

## Risks

- GPS or the processor sleeps with the wrist down. Only a real run shows this.
- The rules differ from those of the phone. The shared file covers every type, jumps, weak positions, wrong clocks, pauses and recovery.
- Large text does not fit on a round screen. A test measures every text on both sizes and in both languages, with the largest text size.

## Check

`reviewer` and `tester`: this is a new feature that records GPS and stores activities.

## Not in step 1

Publishing, the SBOM, the release build and CodeQL for Kotlin belong to step 3. `v2.0.0/main` must not be merged before that.

## Step 1: result

- The owner agreed on 2026-12-30 with the packages that are only in tests: JUnit, AndroidX Test, Compose UI Test and Robolectric.
- All 197 tests of the watch pass, and the 650 of the phone rules. `reviewer` and `tester` rejected the first version and approved the second.
- Pairing and installing worked on the Galaxy Watch 7 of the owner.
- **Still open:** the real run of at least 30 minutes. Step 2 only starts when that is good.

Pull request of step 1: https://github.com/dev-marc/draf/pull/49
