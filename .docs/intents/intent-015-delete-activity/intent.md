# Intent: Delete an activity

- **ID:** intent-015
- **Status:** approved
- **Date:** 2026-12-25
- **Approved by:** @dev-marc
- **Approval date:** 2026-12-25
- **Relevant ADRs:** [ADR 003](../../adr/adr-003-phone-first-storage.md), "Deleting a run"

## Problem

A runner cannot remove an activity from Draf. Test recordings and mistakes stay in the
list and in every new backup.

## Desired outcome

A runner can delete an activity from its own page, after a confirmation that says what
is lost. A backup stays reliable: restoring it brings back every activity in it.

## Affected users and systems

- Runners who use the Android app: the activity page and the list.
- The app's stored runs, and the English and Dutch translations.

## Decisions

### Deleting

- The activity page has an outlined **Delete activity** button at the very bottom, below
  **Download GPX**. Activities without GPS points have it too.
- A dialog asks for confirmation, with the buttons **Delete activity** and **Cancel**.
  Its text depends on whether the activity was in a confirmed backup. Draf cannot check
  whether that backup file still exists.
- After confirming, the activity and all its segments and GPS points are deleted from the
  app's database, completely or not at all. The list opens and Android's own toast says
  "Activity deleted".
- If deleting fails, nothing is deleted, the page stays open and shows a message.
- There is no undo and no recovery period.

### Backups

- Restoring does not change. It brings back every activity in the backup that is not on
  the phone, **including deleted ones**. They count as "Added". This replaces the owner's
  first idea that a deleted activity should stay away after a restore.
- Draf does not remember which activities were deleted.
- New backups leave deleted activities out. Zips that were already saved do not change.
- Deleted activities no longer count for the backup reminder.

### Text

| Where | English | Dutch |
|---|---|---|
| Button | Delete activity | Activiteit verwijderen |
| Dialog title | Delete activity? | Activiteit verwijderen? |
| Not in a backup | This activity is not in a backup. If you delete it, it is gone for good. | Deze activiteit zit niet in een back-up. Na het verwijderen is ze voorgoed weg. |
| In a backup | This activity is deleted from your phone. You can only get it back by restoring a backup that contains it. | Deze activiteit wordt van je telefoon verwijderd. Je krijgt haar alleen terug door een back-up terug te zetten waar ze in zit. |
| Cancel | Cancel | Annuleren |
| Toast | Activity deleted | Activiteit verwijderd |
| Failure | Deleting does not work. Try again. | Verwijderen werkt niet. Probeer het opnieuw. |

### Architecture, dependencies and costs

- This is the phone part of "Deleting a run" in ADR 003, built before the cloud backup. The
  online parts do not exist yet and belong to their own intents. No new ADR is needed.
- No new dependencies, permissions or costs. The toast is part of React Native.

## Exclusions

- Deleting several activities at once, or from the list.
- Undo, and choosing which activities to restore.
- Changing saved backups or GPX files that were already shared. Draf's temporary copy of
  a shared GPX file is cleaned up as before: at the next start or share, once it is over an
  hour old.
- The web app.

## Mockups

[Mockups of all changed screens](designs/delete-activity.html), with made-up data.

## Acceptance criteria

1. Every finished activity, with or without GPS points, can be deleted from its page.
2. Nothing is deleted before confirming. **Cancel** and Android's back button close only
   the dialog.
3. The dialog shows the right text for an activity that was in a confirmed backup and for
   one that was not.
4. After deleting, no run, segment or GPS point of that activity is left in the database,
   and other activities are unchanged.
5. The list opens without the activity, and the toast appears.
6. If the storage fails, the activity stays complete and the message appears. Trying again
   is possible.
7. A new backup does not contain the activity, and it no longer counts for the reminder.
8. Restoring a backup that contains a deleted activity brings it back exactly and counts
   it as added.
9. An activity that is being recorded or paused cannot be deleted.
10. The screens match the mockups, and all text is in both translation files.

## Open questions

None.
