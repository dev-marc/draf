# Intent: Trim the end of an activity, in version 1.4.2

- **ID:** intent-044 (the owner chose this number to match the expected pull request; 042 and 043 are not used)
- **Status:** draft
- **Date:** 2026-12-30
- **Approved by:** -
- **Approval date:** -
- **Relevant ADRs:** new: [ADR 021](../../adr/adr-021-runner-can-trim-the-end.md), which must be accepted before the build. Also
  [ADR 003](../../adr/adr-003-phone-first-storage.md), [ADR 010](../../adr/adr-010-cloud-backup-with-one-password.md) and
  [ADR 016](../../adr/adr-016-one-branch-per-version.md)
- **Mockups:** [menu, trim screen, confirmation and result](designs/app.html), approved by the owner on 2026-12-30

## Problem

A runner who forgets to stop the recording gets an activity with a wrong time, distance, pace and route, and cannot correct it.

## Desired outcome

The runner chooses where a finished activity really ended, and deletes everything after it.

## Affected users and systems

- Everyone with a finished activity that went on for too long.
- The stored activities on the phone, the activity page and its menu, the cloud backup, release notes and documentation.
- The API and the format of exports and backups do not change.

## Decisions

### Choosing the end

- "Trim end" is in the menu of an activity, between "Download GPX" and "Delete activity". It is disabled when the activity has no GPS points, or when
  its statistics could not be calculated.
- It opens a screen with the route, a slider over the recording, and buttons that move the end 10 seconds earlier or later.
- The slider starts at the end of the recording. Until the runner moves it, Trim is disabled.
- While the slider moves, the route shows what will be deleted as a dotted line, and the screen shows the new end, total time and distance, and how much
  time and distance goes.
- What stays always has at least two GPS points.
- The map follows the existing setting. With the map off, the route is drawn without it, and nothing contacts OpenStreetMap.
- Going back changes nothing.

### Deleting

- A confirmation always comes first. It says how much time and distance goes, and that this cannot be undone. It also mentions the cloud backup when the
  activity goes there, and earlier exports when the activity is in one.
- All points after the new end are deleted for good, with the pauses and segments after it.
- It happens completely or not at all. When it fails, nothing has changed, the runner sees a message, and the chosen end stays.
- Afterwards the activity page opens with new statistics, route, charts and splits, and a short message.
- Name, type, description, labels, gear and images stay. The activity can be trimmed again.

### Backups

- The cloud backup gets the trimmed activity in place of the old one, as after editing.
- The activity counts as not yet in an export, so the reminder includes it. Earlier exports still contain the whole recording.

### In general

- No new dependencies, costs or changes on the server.
- The new texts, in English and Dutch, are those in the mockups.

## Out of scope

- Trimming the start, or cutting out a part in the middle.
- Suggesting an end, stopping a recording automatically, and trimming during a recording.
- Undoing.

## Acceptance criteria

1. After trimming, no point, segment or pause after the new end is in the database, a GPX file, a new export or the data for the cloud backup.
2. The time and distance in the list and on the activity page are the same as those shown on the trim screen before confirming.
3. Without moving the slider, after going back and after Cancel, nothing has changed.
4. Trimming works for a new end in a later segment, during a pause and in the first segment. It also works when the phone clock was not equal to GPS time.
5. The slider and buttons cannot leave fewer than two GPS points, or go past the end.
6. When saving fails halfway, the activity is completely as before, and the runner sees the message.
7. An activity in the cloud backup is replaced there, also when it was trimmed without internet or during an upload.
8. After trimming, the activity counts as not yet in an export. An export with the trimmed activity can be restored on an empty phone.
9. With the map off, the trim screen makes no request to OpenStreetMap.
10. The confirmation mentions the cloud backup and earlier exports only when they apply.
11. A screen reader can move the slider, hears the new end, and can finish trimming.
12. All texts are in English and Dutch, and the trim screen works on a small phone and with large text.

The feel of the slider and the map on a real phone can only be checked by the owner.

## Open questions

None.
