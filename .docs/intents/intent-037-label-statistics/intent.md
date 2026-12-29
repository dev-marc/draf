# Intent: Statistics by label, in version 1.4.1

- **ID:** intent-037
- **Status:** draft
- **Date:** 2026-12-29
- **Approved by:** -
- **Approval date:** -
- **Relevant ADRs:** [ADR 003](../../adr/adr-003-phone-first-storage.md) and
  [ADR 016](../../adr/adr-016-one-branch-per-version.md). No new ADR
- **Builds on:** intent-034 (labels) and the statistics menu of intent-035 (gear)
- **Mockups:** [app](designs/app.html)

## Problem

Runners can label activities from 1.4.1, but cannot see how far and how long they went with a label. The totals on the other pages of
Statistics put the distance above the time, or have no time.

## Desired outcome

Runners see the total of each label, and for one label the distance and time by month or calendar week, with the activities behind them. All totals in Statistics look the same.

## Affected users and systems

- Everyone who uses Statistics.
- Statistics, the choices that the app remembers, store images if they show Statistics, release notes and documentation.
- Stored activities, exports, the cloud backup, GPX files, shared images, the API and the way activities are recorded do not change.

## Decisions

### Menu

- The statistics menu of intent-035 gets a page "Labels". Back goes from a label to the list of labels, and from there to the menu.
- If the menu is not in the app yet, it is built here with "Distance and time" and "Labels", as intent-035 describes. "Gear" follows later.

### List of labels

- Each label shows the distance, moving time and number of activities of all time, for all types together.
- The longest distance comes first. Hidden labels come last, below a heading "Hidden", in the same order.
- Labels without activities are not in the list. Without any label in use, a short text says how to add one.

### Page of a label

- The page has the choice between month and week, a filter, the total, and the months or weeks.
- The first time it shows months. Draf then remembers the last choice, for all labels and after a restart. It stays on the phone and is not in
  a backup.
- The filter is a dropdown, "Type of activity". It is only there if the label has activities of two or more types. It has "All" and the
  types that occur, one of which is chosen.
  It applies to everything on the page. It is on "All" each time a label is opened from the list.
- Each month or week shows the distance, moving time and number of activities. The newest comes first, and empty ones are skipped.
- All are closed at first. A tap opens or closes one, and several can be open. An open one shows its activities below it,
  newest first, in exactly the same rows as the list of activities.
- A tap on an activity opens it. Back from there, the page is as the runner left it: the filter, what is open and the place on the page.
- If an activity is changed or deleted meanwhile, the figures follow. If the chosen type no longer occurs, the filter goes to "All". If the
  label has no activities left, the list of labels shows instead.

### Figures

- In every total in Statistics, the distance and moving time are side by side, both in white and equally large. This applies to labels,
  months, weeks and gear. Figures that do not fit side by side become smaller together.
- The rows of activities stay as they are in the list of activities, with the distance in green.
- The time is the moving time. Activities without a known moving time do not add to it. If it is not known for any, there is a dash, as in
  "Distance and time".
- An activity with several labels counts fully for each of them.
- An activity belongs to the month or week in which it started, on the clock of that place, as in "Distance and time".
- Weeks are ISO weeks: from Monday to Sunday, in both languages. A week around New Year is one week. A week shows its number and dates.

### The other pages of Statistics

- "Distance and time": the total of a month for each type gets this layout. The pace or speed goes below it. Nothing else changes.
- "Gear": each piece also shows the moving time, in this layout. It counts only the activities in Draf, because a starting distance has no
  time. Without activities there is a dash. The distance, the order and the rest of the page stay as in intent-035.
- On these two points, this intent replaces intent-035, which says that "Distance and time" only gets another title and that gear shows only
  the kilometres.
- If gear is not in `v1.4.1/main` when this is built, that page is adapted as soon as it is.

### In general

- No new dependencies and no costs.
- All texts are in English and Dutch.
- The release is 1.4.1. Building starts after the owner has merged the labels into `v1.4.1/main`.

## Out of scope

- Charts, an average pace by label and comparing periods.
- Statistics of activities without a label.
- Weeks in "Distance and time".
- Managing labels in Statistics.

## Acceptance criteria

1. Statistics opens the menu, and "Labels" opens the list, with the right totals and order.
2. Hidden labels are last, below "Hidden". Labels without activities are missing. Without labels in use, the explanation shows.
3. The totals of the months, and of the weeks, add up to the total of the label, with and without a filter.
4. Activities on 31 December 2025 and 4 January 2026 are both in week 1, "29 Dec 2025 – 4 Jan 2026". 28 December 2026 is in week 53.
5. A run that starts on Sunday at 23:30 on the local clock is in the week that ends that day, also if the phone is now in another time zone.
6. Opening a month or week shows exactly the activities with this label, and with the chosen type, in that period.
7. The filter is missing with one type. With several, it changes the total, periods and activities. The list of labels does not change.
8. The choice of month or week survives a restart and applies to every label. The filter is on "All" when a label is opened again.
9. Back from an activity, the filter, the open periods and the place on the page are the same.
10. An activity with two labels is in the figures of both.
11. Without a known moving time, there is a dash. With some known, only those are added.
12. The screens look like the mockups, also with a label of 20 characters on a phone of 320 wide.
13. All controls work with a screen reader, which says what is chosen and whether a month or week is open.
14. In "Distance and time" and "Gear", the distance and moving time are side by side, white and equally large, also on a phone of 320 wide.
15. The moving time of gear is the sum of its activities, without anything for the starting distance. Without activities there is a dash.

## Open questions

None.
