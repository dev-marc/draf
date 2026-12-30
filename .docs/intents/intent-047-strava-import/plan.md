# Plan: Import activities from Strava (beta)

Builds [intent-047](intent.md) on branch `v1.4.2/strava-import`, from and to `v1.4.2/main`. Pull request: [dev-marc/draf#47](https://github.com/dev-marc/draf/pull/47).

## Affected parts

| Part | Change |
|---|---|
| `src/app/src/core/strava/` | New: reading the CSV file, GPX, TCX and FIT, what will be imported, and the import |
| `src/app/modules/gzip` | New: own Android module that unpacks `.gz`, with a limit on the size |
| `src/app/src/platform/stravaFiles.ts`, `backupFiles.ts`, `images.ts` | Reading a zip of Strava with the existing code for exports |
| `src/app/src/data/sqlRunStore.ts`, `core/ports.ts` | An import uses the hidden restore that exists. New: figures with a restored activity, and clearing one activity at a time |
| `src/app/src/ui/StravaScreen.tsx`, `useStrava.ts` | New: the page and its steps |
| `SettingsScreen.tsx`, `App.tsx`, `Checkbox.tsx`, `ActivityScreen.tsx` | The row, opening the page, a row with a checkbox, and distance without GPS points |
| Texts, website, privacy page, release notes, app design, READMEs | Updated |

The store images do not change: they do not show the settings. The schema of the database does not change.

## Choices

- **The import analyses each activity itself.** Otherwise the list would analyse thousands of them afterwards, and be read again after each one.
- **Cleaning up goes one activity at a time**, with room for the screen in between. Deleting millions of points at once blocks the screen, and needs hundreds of
  MB for the journal just when the storage may be full. After a crash, this happens in the background after the start of Draf.
- **The activities get the ID `strava-` with the number of Strava**, so that a next import and an export recognise them.
- **A route that `activities.csv` names but that is not in the zip** counts as failed, and is not imported without its route.

- **Cropping to the times of Strava**, as the owner chose after the test with the real export.
- **Room after cancelling:** Draf makes the database smaller again, unless more than 200 MB has to be copied for it: that would keep the screen waiting. The
  room is then used by the next activities, and counts as free in the preview.
- **Changed after trying it:** the owner chose both a rule for mountain biking (by the bike and the name) and choosing the type per row in the preview. It uses the
  type picker of the edit screen, in a window.
- **One queue** for an import, a restore from an export and a restore from the cloud: they use the same hidden tables.

## Risks

- **Speed and memory on a phone:** measured with the real export on a computer, and by the owner on a phone.
- **Damaged or hostile files:** limits on the size, the number of points and the names of files. A damaged file costs only its own activity.
- **Changing what is on the phone:** everything stays hidden until one last transaction. Tests stop the import at every kind of moment.
- **Real data in the repository:** tests make their own files. The real export stays outside it, and only totals are reported.

## Check

`reviewer` and `tester`, separately: this is a new feature that adds stored activities and reads files from outside. There are no screenshots of the built
screens: this environment has no Android device or emulator.

## Result

- Tests of the app: 753 and 521 passed, after merging `v1.4.2/main`. Test dashboard: 95 passed. Types are correct. The signed Android app builds, with a temporary key.
- The real export on a computer: all 3428 activities added in about 35 seconds, 0 failed, 874 MB without photos. A second import adds none. The total distance
  differs less than 1% from Strava. Of the 250 rides without an electric bike, 229 become Mountain biking and 21 Cycling. At 65 activities it differs more than 10%, in the ones looked at mostly because GPS points are missing.
- That test did not make photos smaller, did not use a zip, and did not use the Android module for `.gz`. Those only ran with made-up files or test doubles.
- Not tested on a phone: duration, memory, photos, unpacking, and how fast Draf stays with thousands of activities.
