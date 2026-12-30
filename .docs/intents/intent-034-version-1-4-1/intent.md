# Intent: Version 1.4.1, labels for activities

- **ID:** intent-034
- **Status:** approved
- **Date:** 2026-12-29
- **Approved by:** @dev-marc
- **Approval date:** 2026-12-29
- **Relevant ADRs:** new: [ADR 018](../../adr/adr-018-labels-are-shared-by-choice.md). Also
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
- The edit window, settings, activity page, list, image, storage on the phone, exports, cloud backup, GPX files, store images, privacy page and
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

- Labels are chosen and made in "Edit activity", between the name and description. They cannot be deleted there.
- Choosing and making are saved with the Save button, together with the rest: everything or nothing. A new label can then be chosen for
  every activity, and stays available when no activity has it.
- A hidden label is not offered. If the activity already has it, it is there, so that it can be turned off.
- Typing the name of a hidden label shows that label again and chooses it.

### Settings

- The settings get a row "Labels", which opens a page with all labels and the number of activities that have each.
- A label can be hidden and shown there with a switch. Hidden means only that it is not offered in the edit window: activities that have
  it keep it, and it stays visible in the list, on the activity page and on images.
- This page is the only place to delete a label, also a standard one. A confirmation says how many activities lose it.
- New labels can also be made here, with the same rules.
- A deleted standard label returns when the runner types it again. Renaming is not possible.

### Where they show

- On the activity page below the date and time, and in the list below the name. Without labels, both look as they do now.
- On the image below the name and date, on at most two rows, following ADR 018. The map gets the rest of the space, as with the description.

### Files

- Exports and the cloud backup contain the labels of each activity. Older versions of Draf can still read these files and ignore them.
- Labels in a file that are wrong, too long or too many never cost the activity.
- Restoring an activity adds its labels to those that can be chosen, also when that label was deleted before. A label that is
  hidden on this phone stays hidden. A label that no activity has, and which labels are hidden, are not in a backup.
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
6. Hiding a label removes it from the choices in the edit window, but not from activities. Showing it brings it back. Both survive a restart.
7. Labels can be deleted only in the settings. Deleting shows the right number of activities, and removes it from all of them and from the labels to choose. The activities stay.
8. The standard labels change with the language of the app, and the runner's own do not.
9. The list and activity page show the labels as in the mockups, also with three labels of 20 characters on a phone of 320 wide.
10. With the switch on, the image shows the labels. With it off, or without labels, they are not there and leave no gap.
11. After an export or cloud backup and a restore, the labels are the same. An export from 1.4.0 can still be restored.
12. A GPX file has the labels in `keywords`, with special characters intact, and stays valid GPX 1.1.
13. All label controls work with a screen reader, which says whether a label is chosen.

The real cloud backup and sharing to other apps can only be checked by the owner on a phone.

## Open questions

None.
