# Intent: Clearer details on the activity page, in version 1.4.1

- **ID:** intent-039
- **Status:** approved
- **Date:** 2026-12-30
- **Approved by:** the owner
- **Approval date:** 2026-12-30
- **Relevant ADRs:** [ADR 016](../../adr/adr-016-one-branch-per-version.md). No new ADR.
- **Mockups:** [app](designs/app.html)

## Problem

On the page of an activity, the date, gear, labels and description are loose lines below each other, each in a style of its own.
With the labels and gear of version 1.4.1, this looks messy.

## Desired outcome

The basic information of an activity stands in clear tiles that belong together, and the page is nicer to look at.

## Affected users and systems

- Everyone who opens an activity in the app.
- The activity page, and its image on the store page of Google Play.

## Decisions

- **Date and start time:** two tiles side by side below the name, each with an icon and a small heading.
- **Short date:** "23 Dec 2026", without the day of the week. The list of activities still shows that day.
- **Description:** a tile over the full width below the date, with a heading and without an icon.
- **Gear and labels:** a tile each over the full width, with an icon and a heading, directly below the map and above the charts. The
  tile of the gear shows the icon of its kind.
- **Without a route,** or when the analysis failed, gear and labels are below the figures.
- **Nothing filled in:** no tile.
- **Space:** all blocks on the page, also the figures, route, charts and splits, have the same small space between them as the date and
  the description. Asked by the owner on 2026-12-30, after seeing the first build on a phone.
- No new dependencies, no costs, and no change to stored data.

## Out of scope

- The list of activities, the edit window, the image to share and the statistics.
- Tapping a tile to edit or filter.

## Acceptance criteria

1. Date and start time are side by side at the top, in the local time of the activity.
2. The description is in a tile below them, without an icon, and is shown in full.
3. Gear and labels are directly below the map, in that order, and above the charts.
4. Without a route, or after a failed analysis, gear and labels are still on the page, below the figures.
5. A description, gear or labels that are not there leave no empty tile or gap.
6. The longest names and three labels fit on a phone of 320 wide, without text that is cut off.
7. After an edit, the tiles show the new description, gear and labels.
8. A screen reader reads each tile as one item, with its heading and value.
9. All texts are there in English and Dutch.
10. The space between all blocks on the page is the same.
11. The image of this page for Google Play shows the new layout.

## Open questions

None.
