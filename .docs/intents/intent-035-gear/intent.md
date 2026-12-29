# Intent: Gear for activities, in version 1.4.1

- **ID:** intent-035
- **Status:** draft
- **Date:** 2026-12-29
- **Approved by:** open
- **Approval date:** open
- **Relevant ADRs:** new: [ADR 019](../../adr/adr-019-gear-is-shared-by-choice.md) (proposed). Also
  [ADR 003](../../adr/adr-003-phone-first-storage.md), [ADR 010](../../adr/adr-010-cloud-backup-with-one-password.md),
  [ADR 012](../../adr/adr-012-runner-chooses-what-is-shared.md) and [ADR 016](../../adr/adr-016-one-branch-per-version.md)
- **Mockups:** [app and image](designs/app.html)

## Problem

Draf shows how far you went for each type of activity, but not how many kilometres your shoes or bike have made.

## Desired outcome

Runners link gear to an activity and see the total kilometres of each kind of gear.

## Affected users and systems

- Everyone who uses Draf.
- The screen before Start, edit window, activity page, statistics, settings, image, storage on the phone, exports, cloud backup, GPX
  files, store images, privacy page and documentation.
- The API, the encryption and the way GPS is recorded do not change.

## Decisions

### Gear

- There are seven fixed kinds, each with an icon: shoes (a running shoe, tilted, just before it lands), bike, road bike, mountain bike, horse, swim buoy and other.
  In Dutch: Schoenen, Fiets, Racefiets, Mountainbike, Paard, Zwemboei and Overig.
- There is one of each kind. The runner can give each kind one name, such as "Zwarte flits" for the road bike.
- A name has at most 30 characters, without line breaks or commas, because GPX separates keywords with commas. It is the same in every
  language. Without a name, Draf shows the kind in the language of the app.
- The name belongs to the kind, not to the activity: a new name also shows with older activities.
- An activity has one kind of gear or none. Gear is separate from the labels of intent-034.

### Choosing

- The runner chooses before Start, in one row below the types that opens a list. "None" is in the list too.
- Draf suggests the gear of the most recent activity of the chosen type, including later changes and "None". Without such an activity,
  or when that gear is hidden, it suggests "None". Choosing another type changes the suggestion.
- During a recording the gear is fixed, like the type.
- "Edit activity" has the same row, below the type. It is saved with the Save button, together with the rest. Changing the type there
  does not change the gear.
- Existing activities have no gear. The runner can add it.

### Kilometres

- Statistics gets a row "Gear" at the top, which opens a page with gear. The statistics by month do not change.
- The page shows for each kind the total of all time: the starting distance plus the distance of all finished activities with that gear,
  with one decimal. The most kilometres come first. There is no total of all gear together.
- Gear without activities and starting distance is below that, under "Not used yet".
- Tapping a kind changes its name and starting distance. The starting distance is the number of kilometres from before Draf, as a whole number from 0 to 999,999. Empty is 0.
- A deleted activity no longer counts. A restored one does.

### Hiding

- The settings get a row "Gear", which opens a page with a switch for each kind. All are on at first.
- Hidden gear cannot be chosen before Start or in the edit window, and is not on the page with gear.
- Activities that have it keep it. It stays visible on the activity page, on images and in files. In the edit window it stays chosen
  until the runner chooses something else.
- The name, kilometres and starting distance are kept, and are back when the switch is turned on again.
- When all gear is hidden, the row before Start and in Statistics is not there. The edit window only has it for an activity with gear.

### Where it shows

- On the activity page: icon and name, or the kind without a name, below the date and time. Not in the list of activities.
- On the image: the same, below the name and date, following ADR 019. Labels, if any, come below it.

### Files

- Exports and the cloud backup contain the kind of gear of each activity. Older versions of Draf can still read these files and ignore it.
- Unknown gear in a file never costs the activity: it then has no gear.
- Changing gear updates the activity in the cloud backup.
- Names, starting distances and hidden gear are only on the phone and in no backup. The page with gear says so for the names and
  starting distances.
- GPX files have the name of the gear, or the kind without a name, in `keywords`, after any labels.

### In general

- No new dependencies and no costs.
- All texts are in English and Dutch. The store images, release notes, privacy page and documentation are updated where they describe this.
- The release is 1.4.1, together with the labels of intent-034. Whichever is merged second is adapted to the other.

## Out of scope

- More than one of a kind, and more than one kind for an activity.
- Starting again at 0 for new shoes: the total then goes on.
- Reminders to replace gear.
- Kilometres of gear by month.
- Reading gear from GPX files.

## Acceptance criteria

1. After an update from 1.4.0, all activities are still there, without gear.
2. All seven kinds and "None" can be chosen before Start, and the activity has that gear afterwards, also when the app was closed during
   the recording.
3. After a ride with the road bike, Draf suggests the road bike for the next ride, and still the shoes for a run if those were used last.
4. Changing or removing gear in the edit window changes the totals. Cancelling changes nothing. If saving fails, nothing has changed and a
   message says so.
5. A starting distance of 3,200 km and activities of 10.5 and 20 km give 3,230.5 km. Letters, negative numbers and decimals cannot be saved.
6. A name shows everywhere instead of the kind, also with older activities and after a restart. Clearing it brings back the kind. Where
   gear is chosen or managed, the kind is below the name. A name of 30 characters fits on a phone of 320 wide and in the image.
7. Deleting an activity lowers the total of its gear.
8. Hidden gear is gone from the lists and the page with gear, but not from activities that have it. Editing the name of such an activity
   does not remove the gear. Turning the switch on brings back the same kilometres. All of this survives a restart.
9. With the switch for sharing on, the image has the icon and name. With it off, they are not there and leave no gap. Without gear there
   is no switch.
10. After an export or cloud backup and a restore, the kind of gear of each activity is the same. An export from 1.4.0 can still be restored.
11. A GPX file has the gear in `keywords` and stays valid GPX 1.1. Without gear and labels there is no `keywords`.
12. The screens look like the mockups, and Start is visible without scrolling on a phone of 320 wide.
13. All controls work with a screen reader, which says which gear is chosen and whether a switch is on.

The real cloud backup and sharing to other apps can only be checked by the owner on a phone.

## Open questions

None.
