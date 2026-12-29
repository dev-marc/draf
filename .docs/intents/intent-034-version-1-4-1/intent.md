# Intent: Version 1.4.1, labels for activities

- **ID:** intent-034
- **Status:** draft
- **Date:** 2026-12-29
- **Approved by:** open
- **Approval date:** open
- **Relevant ADRs:** new: [ADR 018](../../adr/adr-018-labels-are-shared-by-choice.md) (proposed). Also
  [ADR 003](../../adr/adr-003-phone-first-storage.md), [ADR 010](../../adr/adr-010-cloud-backup-with-one-password.md),
  [ADR 012](../../adr/adr-012-runner-chooses-what-is-shared.md), [ADR 014](../../adr/adr-014-description-is-shared-by-choice.md) and
  [ADR 016](../../adr/adr-016-one-branch-per-version.md)
- **Mockups:** [app and image](designs/app.html)

## Problem

An activity has a type, name and description, but you cannot mark what it was for, such as a race or recovery, in a way that you see at once.

## Desired outcome

Runners put labels on their activities, decide themselves which labels there are, and can show them on a shared image.

## Affected users and systems

- Everyone who uses Draf.
- The edit window, activity page, list, image, storage on the phone, exports, cloud backup, GPX files, store images, privacy page and
  documentation.
- The API, the encryption and the way activities are recorded do not change.

## Decisions

### Labels

- An activity has at most three labels, next to its type. The type does not change.
- "Race" and "Recovery" are there from the start. They follow the language of the app: in Dutch "Wedstrijd" and "Herstel".
- Labels that the runner makes stay as typed, in every language. They have 1 to 20 characters, without line breaks or commas, because
  GPX separates labels with commas.
- Capitals do not make another label. Typing a label that exists, or a standard label in either language, chooses that one.
- The standard labels come first, then the runner's own in alphabetical order. All labels look the same.

### Edit window

- Labels are chosen, made and deleted in "Edit activity", between the name and description.
- Choosing and making are saved with the Save button, together with the rest: everything or nothing. A new label can then be chosen for
  every activity, and stays available when no activity has it.
- Every label can be deleted, also the standard ones. A confirmation says how many activities lose it. Deleting happens at once,
  so cancelling the edit window does not bring the label back.
- A deleted standard label returns when the runner types it again. Renaming is not possible.

### Where they show

- On the activity page below the date and time, and in the list below the name. Without labels, both look as they do now.
- On the image below the name and date, on at most two rows, following ADR 018. The map gets the rest of the space, as with the description.

### Files

- Exports and the cloud backup contain the labels of each activity. Older versions of Draf can still read these files and ignore them.
- Labels in a file that are wrong, too long or too many never cost the activity.
- Restoring an activity adds its labels to those that can be chosen, also when that label was deleted before. A label that no
  activity has is not in a backup.
- Changing or deleting labels updates the affected activities in the cloud backup.
- GPX files have the labels in the standard field `keywords`, standard labels in the language of the app at that moment.

### In general

- No new dependencies and no costs. Existing activities stay as they are, without labels.
- All texts are in English and Dutch. The store images, release notes, privacy page and documentation are updated where they describe this.
- The release is 1.4.1.

## Out of scope

- Filtering or searching by label, and statistics by label.
- Renaming labels, and labels with their own colour.
- Choosing labels before, during or directly after a recording, other than in the edit window.
- Reading labels from GPX files.

## Acceptance criteria

1. After an update from 1.4.0, all activities are still there and "Race" and "Recovery" can be chosen.
2. A runner can choose up to three labels. A fourth cannot be chosen or made until one is turned off.
3. A new label is still there after a restart and can be chosen for another activity.
4. Typing "duurloop" when "Duurloop" exists makes no second label. An empty label cannot be added.
5. Cancelling the edit window saves no new or changed labels. If saving fails, nothing has changed and a message says so.
6. Deleting a label shows the right number of activities, and removes it from all of them and from the labels to choose. The activities stay.
7. The standard labels change with the language of the app, and the runner's own do not.
8. The list and activity page show the labels as in the mockups, also with three labels of 20 characters on a phone of 320 wide.
9. With the switch on, the image shows the labels. With it off, or without labels, they are not there and leave no gap.
10. After an export or cloud backup and a restore, the labels are the same. An export from 1.4.0 can still be restored.
11. A GPX file has the labels in `keywords`, with special characters intact, and stays valid GPX 1.1.
12. All label controls work with a screen reader, which says whether a label is chosen.

The real cloud backup and sharing to other apps can only be checked by the owner on a phone.

## Open questions

None.
