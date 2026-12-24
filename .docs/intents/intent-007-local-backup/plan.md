# Plan: Local encrypted backup and restore

- **Intent:** [intent-007](intent.md)
- **Date:** 2026-12-24
- **Pull request:** [dev-marc/draf#4](https://github.com/dev-marc/draf/pull/4)
- **Check:** reviewer and tester. It is a new feature that touches stored runs, privacy and
  security.

## Affected parts

| Part | Change |
|---|---|
| `src/app/src/core/backup.ts` | Password, file format, and making and restoring a backup. No native code |
| `src/app/src/data/sqlRunStore.ts` | Schema version 2: which runs are backed up, a list of runs being restored, and settings |
| `src/app/src/platform/` | Zip, folder picker, share menu, protected storage and clipboard |
| `src/app/src/ui/` | Back-up screen, Back-up button and reminder |
| `src/app/app.config.ts` | Version 1.1.0, and two unused fingerprint permissions blocked |
| Documentation | App design, app README |

## Zip format

All names are flat, so files can be added run by run and little readable data is on disk
at once:

- `draf-back-up.json`: format number and number of runs.
- `run-001.json`: the original data of the oldest run, and so on.
- `run-001.gpx`: the same GPX file as the "GPX downloaden" button makes, if the run has
  points.

## Steps

1. Test the zip library in a real Android build, and its output in 7-Zip.
2. Build the format, password and store with unit tests.
3. Build the native part and the screens with interface tests.
4. Run all tests, build the APK and have the agents check the work.

## Zip library test

Passed before the rest was built. `react-native-zip-archive` 9.5.3 builds into a signed
release APK with unchanged permissions. Its engine, zip4j 2.11.5, ran on a PC with the
library's own code around it: 7-Zip opens the AES-256 zip with the password and gives back
identical files, 2,000 of 2,000 wrong passwords are refused, and a damaged file does not
affect the others. It has not run on a phone yet.

## Test result (2026-12-24)

Type check, 230 logic and storage tests, 99 interface tests and 23 processing tests pass.
The reviewer and the tester approved commit `f3bc514`; only tests and documentation
changed after that. The first fix round was rejected once: a lock stayed on when Android
destroyed the screen while a picker was open. The signed APK 1.1.0 is built from
`f3bc514`. Not tested on a phone; that is the owner's manual test.

## Risks

- **A restore that stops halfway.** Restored runs stay hidden until the whole restore is
  done. Hidden ones are removed on failure or at the next start.
- **Readable files left behind.** Each run's files are deleted straight after zipping, and
  the folder is emptied at every start.
- **The random source.** The password uses Android's `UUID.randomUUID`, which draws from
  `SecureRandom`. That avoids a fourth dependency. The fixed bits of a UUID are skipped.
- **Native behaviour** of pickers, protected storage and sharing is only simulated in the
  automated tests. The owner's manual test covers it.
