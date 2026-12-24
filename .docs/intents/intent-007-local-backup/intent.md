# Intent: Local encrypted backup and restore

- **ID:** intent-007
- **Status:** approved
- **Date:** 2026-12-24
- **Approved by:** @dev-marc
- **Approval date:** 2026-12-24
- **Relevant ADRs:** [ADR 003](../../adr/adr-003-phone-first-storage.md), step 1

## Problem

Runs exist only in the app's database on the phone. Losing the phone or uninstalling
Draf loses every run that was not shared by hand, one by one.

## Desired outcome

A runner can save all runs in one password-protected zip, keep it wherever they like, and
restore it exactly on the same or another phone. The normal GPX files in the zip can
also be used without Draf.

## Affected users and systems

- Runners who use the Android app. The web app and API do not change.
- The app's database, start screen, translations and generated Android project.

## Decisions

### Screen

- A **Back-up** button next to the Draf logo on the start screen opens a separate Back-up
  screen. Neither can be reached while recording or paused.
- The Back-up screen shows when the last backup was made and how many activities are not
  in it. It has the actions to make a backup, restore one and create a new password. The
  last one appears only when the phone has a password.

### Making a backup

- A backup is made only when the runner asks for it: one AES-256 zip with all finished
  runs. Progress is shown.
- Each run with GPS points has a normal GPX file. The zip also holds the original data of
  every run, including runs without points, because GPX files leave out accuracy,
  inaccurate points and pause times.
- The zip is named like `draf-back-up-2026-12-24.zip`. Names inside it contain no dates.
- The runner chooses a folder, and Draf checks the written file before it reports success.
  Or the runner uses the share menu, after which Draf asks whether the backup was saved.
- Only a checked folder save or a "yes" after sharing counts as a backup. After either,
  Draf advises keeping a copy outside the phone.
- Readable files needed to make or open a zip exist only in Draf's private temporary
  folder. They are deleted straight afterwards and again at the next start.

### Password

- The app calls it **back-upwachtwoord**: 25 random characters in five groups, without
  characters that look alike. The hyphens are part of it.
- It is created at the first backup and shown once, with a copy button. The runner must
  enter the last group to continue. If they stop before that, it is dropped.
- It is kept in Android's protected storage and used for later backups. If that storage
  loses it, Draf creates a new one at the next backup.
- A new password follows the same steps and leads straight to a new backup. The app says
  that older zips still need the old password.

### Restoring

- The runner chooses a zip. Draf first tries the phone's password and asks for one only if
  that fails. Spaces and lower-case letters are corrected. Trying again is unlimited.
- If the phone has no password, a correctly entered one becomes the phone's password. If
  it has one, that stays.
- Missing runs are added, each completely or not at all. Existing runs never change.
- Damaged runs are skipped. The result shows how many runs were added, were already there
  and could not be restored.
- Nothing is restored, with a clear message, if the file is not a Draf backup, cannot be
  read, comes from a newer version of Draf or does not fit in the free storage.

### Reminder

- The start screen shows a reminder from five finished runs that are not in a confirmed
  backup. Restored runs do not count. "Later" hides it for a week. It is never a phone
  notification.

### Dependencies

All three are free and MIT-licensed, and approved by the owner on 2026-12-24:

| Dependency | Used for |
|---|---|
| `react-native-zip-archive` | Making and opening AES-256 zips |
| `expo-secure-store` | Keeping the password in Android's protected storage |
| `expo-clipboard` | Copying the password |

The zip library is tested first in a real Android build. If it fails, work stops and the
owner chooses an alternative.

## Exclusions

- Importing GPX files from other apps.
- Automatic backups, cloud backup, accounts and internet permission.
- Deleting runs.
- The icon per run that shows whether it is only on the phone or also on the server. This
  is a requirement for the cloud backup intent (ADR 003, step 3).

## Mockups

[Mockups of all screens](designs/back-up.html), with made-up data. Changes to the
start screen are the Back-up button and the reminder.

## Acceptance criteria

1. A backup holds every finished run. Restoring it into an empty app gives back all
   stored data exactly, including pauses, accuracy and runs without points.
2. The zip opens in 7-Zip with the password and not without it, uses AES-256, and its GPX
   files are the same as those from the existing GPX button.
3. Restoring the same zip twice adds nothing the second time and changes no existing run.
4. With one damaged run, the others are restored and the count is right. A wrong password,
   another kind of file, an unreadable zip, a newer version and full storage each give
   their own message and change nothing.
5. The password has about 125 bits of randomness from a secure source, is shown once, is
   never logged, and is saved only after the last group was entered correctly.
6. A cancelled or failed save, or a "no" after sharing, does not count as a backup.
7. No readable temporary files remain after success, failure or a restart.
8. The reminder appears at five runs and not at four, stays away for a week after "Later",
   and disappears after a confirmed backup.
9. Recording and existing runs are unaffected by updating the app.
10. The release build still has no `INTERNET` permission, and no new permissions.
11. The screens match the mockups, and all text comes from the Dutch translation file.
12. The pull request contains the manual test below, with a checkbox per step, a link to
    the APK or how to build it, and what has already been tested automatically.

## Manual test by the owner

The owner does this on their own phone before merging. The final steps go in the pull
request.

**Before you start.** Step 5 deletes everything Draf has stored. Save your real runs first
with the "GPX downloaden" button. Those files keep the routes, but Draf cannot import them
yet. Install the new APK over the current app; do not uninstall it first.

| # | Do this | You should see |
|---|---|---|
| 1 | Open Draf after the update | All your runs, unchanged, and a Back-up button |
| 2 | Tap **Back-up maken**, save the password in your password manager and enter the last group | You cannot continue with a wrong group |
| 3 | Choose a folder | "Back-up gemaakt", and 0 activities not in the backup |
| 4 | Copy the zip to your computer, open it in 7-Zip, and open one GPX file on Draf's test page | It asks for the password; the route is right |
| 5 | Only if step 4 worked: write down the number of runs and the date, distance and time of a few. Uninstall Draf and install it again | An empty list |
| 6 | Copy the zip to the phone if needed, tap **Back-up terugzetten** and enter a wrong password first | A clear message, and you can try again |
| 7 | Enter the right password | The same number of runs, with the same dates, distances and times |
| 8 | Restore the same zip again | No password needed, and 0 activities added |
| 9 | Make another backup with **Delen** and send it to an app such as Google Drive | Draf asks whether it was saved; the file is there |
| 10 | Record a short run with a pause, then stop | Recording works as before, no Back-up button while recording, and 1 activity not in the backup |
| 11 | Create a new password and finish the backup | The new zip opens with the new password, the old zip with the old one |

If step 4 or 7 fails, do not merge. Your runs are still in the zip and the GPX files.

## Open questions

None.
