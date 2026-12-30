# Intent: Another type of activity, "Other", in version 1.4.1

- **ID:** intent-038
- **Status:** approved
- **Date:** 2026-12-30
- **Approved by:** the owner
- **Approval date:** 2026-12-30
- **Relevant ADRs:** [ADR 013](../../adr/adr-013-type-of-activity-is-always-shared.md) and
  [ADR 016](../../adr/adr-016-one-branch-per-version.md). No new ADR.
- **Mockups:** [app](designs/app.html)

## Problem

Draf has seven types of activity. Someone who does something else, such as skating or kayaking, has to choose a type that is wrong.

## Desired outcome

Runners can record any other activity under a type of its own, "Other".

## Affected users and systems

- Everyone who uses Draf.
- The choice of type before Start and in the edit window, and every place that shows a type: list, activity page, statistics and image.
- Storage on the phone, exports, cloud backup and GPX files, which get one new value.
- Store texts and images, release notes, Project Website and documentation.

## Decisions

- **Name:** "Other" in English and "Overig" in Dutch.
- **Place:** the eighth and last type, after swimming. It fills the empty place in the second row.
- **Icon:** a standing stick figure, in the same line as the other icons.
- **Rules:** those of cycling: km/h, splits of 1 km, GPS above 100 km/h is ignored, and below 1.8 km/h counts as standing still.
  GPS errors between 36 and 100 km/h are therefore filtered less well in slow activities.
- **Name from Draf:** ends with "Activity", such as "Morning Activity", in every language. This word can never change, because existing
  activities would get another name.
- **Files:** the type is stored as `other` in exports and the cloud backup, and is `other` in GPX files.
- **Older versions of Draf** that restore such an activity show it as road running, as they already do with every unknown type.
- Everything else works as with the other types, including labels, gear and the suggestion of gear by type.
- No new dependencies and no costs.
- Texts that say "seven types" say "eight types" and name the new one, in English and Dutch.

## Out of scope

- A name or icon for this type that the runner chooses.
- Changes to the other seven types.

## Acceptance criteria

1. Before Start and in the edit window, "Other" is the last of eight types, in two full rows, also on a phone of 320 wide.
2. An activity of this type shows km/h and splits of 1 km. A step at 90 km/h counts, and one at 110 km/h does not.
3. Without a name of its own, it is called for example "Morning Activity". Changing the type to walking makes that "Morning Walk".
4. After a restart, Draf still has "Other" as the last chosen type, and the activity still has its type.
5. After an export or cloud backup and a restore, the activity still has this type. A GPX file has `other` as its type.
6. Statistics counts it as a type of its own. The image shows its icon.
7. A screen reader says "Other" or "Overig".
8. The seven existing types keep their values, names, icons and figures.
9. No text for users still says that there are seven types.

## Open questions

None.
