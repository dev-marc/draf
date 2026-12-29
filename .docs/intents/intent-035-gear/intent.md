# Intent: Gear for activities, in version 1.4.1

- **ID:** intent-035
- **Status:** approved
- **Date:** 2026-12-29
- **Approved by:** the owner
- **Approval date:** 2026-12-29
- **Relevant ADRs:** new: [ADR 019](../../adr/adr-019-gear-is-shared-by-choice.md) (accepted). Also
  [ADR 003](../../adr/adr-003-phone-first-storage.md), [ADR 010](../../adr/adr-010-cloud-backup-with-one-password.md),
  [ADR 012](../../adr/adr-012-runner-chooses-what-is-shared.md) and [ADR 016](../../adr/adr-016-one-branch-per-version.md)
- **Mockups:** [app and image](designs/app.html)

## Problem

Draf shows how far you went for each type of activity, but not how many kilometres your shoes or bike have made.

## Desired outcome

Runners keep a list of their gear, link gear to an activity and see the total kilometres of each piece.

## Affected users and systems

- Everyone who uses Draf.
- The screen before Start, edit window, activity page, statistics, settings, image, storage on the phone, exports, cloud backup, GPX
  files, store images, privacy page and documentation.
- The API, the encryption and the way GPS is recorded do not change.

## Decisions

### Gear

- The list is empty at first. The runner adds gear, as many pieces as they want, also several of the same kind.
- Each piece has a kind, a name and a starting distance. All three can be changed later.
- There are seven kinds, each with an icon: shoes (a running shoe, tilted, just before it lands on the forefoot), bike, road bike, mountain bike, horse,
  swim buoy and other. In Dutch: Schoenen, Fiets, Racefiets, Mountainbike, Paard, Zwemboei and Overig.
- The name can be empty: Draf then shows the kind, in the language of the app. A name has at most 30 characters, without line breaks or
  commas, because GPX separates keywords with commas. Two pieces may have the same name.
- The starting distance is the number of kilometres from before Draf, as a whole number from 0 to 999,999. Empty is 0.
- Changes also show with older activities.
- An activity has one piece of gear or none. Gear is separate from the labels of intent-034.

### Choosing

- The runner chooses before Start, in one row below the types that opens a list with "None" and all gear that is not hidden. New gear can
  be added from there, and is then chosen.
- Draf suggests the gear of the most recent activity of the chosen type, including later changes and "None". Without such an activity,
  or when that gear is hidden, it suggests "None". Choosing another type changes the suggestion.
- During a recording the gear is fixed, like the type.
- "Edit activity" has the same row, below the type. It is saved with the Save button, together with the rest. Changing the type there
  does not change the gear.
- Existing activities have no gear. The runner can add it.

### Kilometres

- Statistics becomes a menu with two pages: "Distance and time" ("Afstand en duur") and "Gear" ("Uitrusting"). Back on either page returns
  to the menu.
- "Distance and time" is the page that Statistics is now: by month, with the activities of that month. Only its title changes.
- The page with gear shows for each piece the total of all time: the starting distance plus the distance of all finished activities with it, with
  one decimal. The most kilometres come first. There is no total of all gear together.
- Gear is added there, and changed or deleted by tapping it.
- A deleted activity no longer counts. A restored one does.

### Hiding and deleting

- The settings get a row "Gear", which opens a page with all gear and a switch for each piece, on at first. Gear can be added, changed and
  deleted there too, also when it is hidden.
- Hidden gear cannot be chosen before Start or in the edit window, and is not on the page with gear in Statistics.
- Activities that have it keep it. It stays visible on the activity page, on images and in files. In the edit window it stays chosen
  until the runner chooses something else. Turning the switch on brings everything back.
- Gear can always be deleted. A confirmation says how many activities lose it. Those activities stay, without gear.

### Where it shows

- On the activity page: icon and name below the date and time. Not in the list of activities.
- On the image: the same, below the name and date, following ADR 019. Labels, if any, come below it.
- Where gear is chosen or managed, the kind is below the name.

### Files

- Exports and the cloud backup contain, with each activity, its gear: kind, name, starting distance and whether it is hidden. Older
  versions of Draf can still read these files and ignore it.
- Gear that no activity has is not in a backup.
- Restoring an activity adds its gear if it is not on the phone, also when it was deleted before. Gear that is on the phone stays as it
  is there. When files differ about the same gear, the most recent change counts.
- Gear in a file that is wrong never costs the activity. An unknown kind becomes "other".
- Changing, hiding or deleting gear updates all its activities in the cloud backup.
- GPX files have the name of the gear, or the kind without a name, in `keywords`, after any labels.

### In general

- No new dependencies and no costs.
- All texts are in English and Dutch. The store images, release notes, privacy page and documentation are updated where they describe this.
- The release is 1.4.1, together with the labels of intent-034. Whichever is merged second is adapted to the other.

## Out of scope

- More than one piece of gear for an activity.
- Reminders to replace gear.
- Kilometres of gear by month.
- A backup of gear that no activity has.
- Reading gear from GPX files.

## Acceptance criteria

1. After an update from 1.4.0, all activities are still there, without gear, and the list of gear is empty.
2. A runner can add two mountain bikes with their own names, link them to different activities, and see separate totals.
3. Gear chosen before Start is with the activity afterwards, also when the app was closed during the recording.
4. After a ride with one of the bikes, Draf suggests that bike for the next ride, and still the shoes for a run if those were used last.
5. Changing or removing gear in the edit window changes the totals. Cancelling changes nothing. If saving fails, nothing has changed and a
   message says so.
6. A starting distance of 3,200 km and activities of 10.5 and 20 km give 3,230.5 km. Letters, negative numbers and decimals cannot be saved.
7. A changed name shows everywhere, also with older activities and after a restart. Without a name, the kind shows. A name of 30
   characters fits on a phone of 320 wide and in the image.
8. Deleting an activity lowers the total of its gear.
9. Hidden gear is gone from the lists to choose from and the page in Statistics, but not from activities that have it. Editing the name of
   such an activity does not remove the gear. Turning the switch on brings back the same kilometres. All of this survives a restart.
10. Deleting gear shows the right number of activities and removes it from all of them. The activities stay, and other gear does not change.
11. With the switch for sharing on, the image has the icon and name. With it off, they are not there and leave no gap. Without gear there
    is no switch.
12. After an export or cloud backup and a restore on an empty phone, each activity has the same gear, with the same name, starting distance,
    total and hidden or not. Restoring twice adds nothing twice. An export from 1.4.0 can still be restored.
13. A GPX file has the gear in `keywords`, with special characters intact, and stays valid GPX 1.1. Without gear and labels there is no
    `keywords`.
14. The screens look like the mockups, and Start is visible without scrolling on a phone of 320 wide.
15. Statistics opens the menu, also without activities or gear. "Distance and time" works as Statistics did in 1.4.0: an activity opened
    from it returns to the same month.
16. All controls work with a screen reader, which says which gear is chosen and whether a switch is on.

The real cloud backup and sharing to other apps can only be checked by the owner on a phone.

## Open questions

None.
