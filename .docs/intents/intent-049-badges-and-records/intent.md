# Intent: Badges and personal records, in version 1.5.0

- **ID:** intent-049
- **Status:** draft
- **Date:** 2027-01-02
- **Approved by:**
- **Approval date:**
- **Relevant ADRs:** [ADR 003](../../adr/adr-003-phone-first-storage.md), [ADR 012](../../adr/adr-012-runner-chooses-what-is-shared.md),
  [ADR 016](../../adr/adr-016-one-branch-per-version.md) and [ADR 017](../../adr/adr-017-cloud-api-without-shared-runs.md). No new ADR: the
  owner decided that more details in the shared image are not an architecture decision. They follow ADR 012.
- **Mockups:** [app and image](designs/app.html)

## Problem

Draf shows totals, but not what a runner achieved: nothing tells you that a run had your fastest 5 km, or was your farthest of the year.

## Desired outcome

Runners see their personal records per distance, and activities get badges for what they achieved at that moment.

## Affected users and systems

- Everyone who uses Draf.
- The overview, activity page, statistics, settings, shared image, storage on the phone, store images, style guide, privacy page and
  documentation.
- Recording, GPX files, exports, the cloud backup and the API do not change.

## Decisions

### Results on a distance

- The result is the time of the fastest stretch of that distance within an activity. Each activity has at most one result per distance.
- The clock keeps running during pauses and while standing still.
- The distance is the one that Draf measures. An activity that is shorter, even by a few metres, has no result.
- Each type of activity has its own results:

| Type | Distances |
|---|---|
| Road running | 1 km, 5 km, 10 km, 10 miles, half marathon, 30 km, marathon |
| Trail running | 1 km, 5 km, 10 km, half marathon, marathon |
| Walking | 5 km, 10 km, 20 km, 40 km |
| Cycling | 20 km, 40 km, 100 km, 160 km |
| Mountain biking | 10 km, 20 km, 40 km |
| Swimming | 500 m, 1 km, 2 km, 5 km |
| Bootcamp, other | None |

- Ten miles is 16,093.44 m, a half marathon 21,097.5 m and a marathon 42,195 m.
- Activities without GPS points have no results on a distance.

### Personal records

- The three fastest activities of all time for each distance and type, as they are now. A faster activity moves the others down.
- They are only about speed on a distance, never about duration or total distance.
- Each record is a medal: gold, silver or bronze, with the place.

### Badges

- A badge belongs to an activity and says what it achieved at that moment. A later activity never takes it away.
- There are four types, each with a 1st, 2nd and 3rd place within the type of activity: fastest ever and fastest of the year for each
  distance, and farthest and longest of the year for the whole activity. Longest is about moving time.
- Draf compares each activity with the earlier ones, in order of start time. The year is the calendar year on the clock of the place of
  the activity.
- An activity must beat at least one earlier activity. The only exception is the first result ever on a distance, which is the fastest ever.
  On an equal result, the earlier activity keeps its place.
- There is at most one badge for each distance. An all-time badge goes before a yearly one, whatever the places.
- Importing, restoring, deleting or trimming an activity, or changing its type, can change the badges of that activity and later ones.
- Each badge is a shield with a symbol: a bolt for fastest, an arrow for farthest, an hourglass for longest. All-time is filled and yearly
  is outlined. The place is in the corner.

### Where it shows

- **Overview:** below the icon of the type. A medal with the place of the best current record, in its color. Without a record, a shield: with one
  badge that badge with its symbol and place, and with more the number of badges. Without both, nothing. A medal or shield never
  appears without a number.
- **Activity page, next to the distance:** the same medal and the same shield, side by side. Pressing one scrolls to its block. The owner
  decides on these marks when approving the mockups.
- **Activity page, between gear and labels:** a block "Personal records" and a block "Badges", always visible when there is something in them.
- **Statistics:** a new row "Personal records" opens a page with one type of activity at a time and the top 3 for each distance. Each line
  has the name of the activity, and below it the time, pace or speed, and date. Pressing it opens the activity. The other rows do not change.
- **Shared image, records:** at most two, the best first, below each other in the top right corner. Each has its medal and "PR" with the
  distance, such as "PR 5K" or "PR half marathon" ("PR halve marathon"). When the name or date leaves no room, they are on a line of their
  own above the badges; the name is not cut for them.
- **Shared image, badges:** on their own lines below the name, date, gear, labels and description, with a thin line in between. Each has its
  shield and is written in full, such as "2nd fastest 10K ever". There are two next to each other, or one when the texts are longer, on at
  most two lines, the best first. What does not fit is left out of the image, so that the map keeps its room.
- On the image, distances are short: K for kilometres and M for miles, in both languages. Half marathon and marathon are written in full, and
  500 m for swimming stays as it is. The app itself keeps "5 km" and "10 miles".
- All icons on the image are in one column, and the name, date, gear and badges start at the same place beside it. This also moves
  the gear on images without records and badges.
- **Shared image, switches:** "Personal records" and "Badges" each have one. Both are on at first and remembered. A switch is hidden when the
  activity has none of them, also when they are hidden in the settings.
- There is no notification when a runner earns something.

### Settings

- A new row "Badges and records" opens a page with a switch for each of the four types of badges, and for each distance of each type of
  activity. Everything is on at first.
- A distance that is off disappears from badges and personal records, everywhere.
- Turning something off only hides it. Places do not change, and turning it on brings everything back. With "Fastest ever" off, an activity shows
  its yearly badge for that distance, if it has one. Personal records stay.

### Technique

- Results are calculated and stored on the phone. Existing activities are calculated once in the background, as the moving time was before.
  Until that is done, Draf shows no medals or shields, so that it never shows a wrong one. The page with records says that Draf is busy.
- An activity that cannot be analysed is skipped and does not hold up the rest.
- Results are not in exports or backups. They are calculated again after restoring.
- GPS errors are filtered as they are now. A wrong record that gets through disappears by trimming or deleting the activity, or changing its
  type.
- Each activity has one stored result per distance, separate from how it was calculated. A chip time can later replace it.
- Gold, silver and bronze are new colors, only for medals. The style guide gets this exception.
- No new dependencies and no costs. All texts are in English and Dutch. In Dutch: "Persoonlijke records" and "Badges".

## Out of scope

- Chip times. They get their own intent, because they also affect entering, backups, pace and statistics.
- Distances that the runner chooses.
- Badges for anything else, such as streaks or elevation.

## Acceptance criteria

1. A 10 km run with its fastest 5 km in the middle has that stretch as its 5 km result, also across a pause, with the time of the pause
   included. A run of 4.99 km has no 5 km result.
2. After a faster 5 km, the old number 1 is second on the page with records and has a silver medal, but keeps its badge "Fastest 5 km ever".
3. The first 5 km ever gets a badge. The first activity of a year gets no yearly badge. A slower second activity gets none either.
4. An activity that is both fastest ever and fastest of the year on a distance has one badge for it.
5. Importing an older, faster activity gives the same badges as when it had been recorded in time. So does deleting one.
6. A trail run never changes the places of road runs. Changing the type moves the results to the other type.
7. An activity at 23:30 local time on 31 December counts for that year, also when it is already the next year in UTC.
8. Activities without GPS points can have a badge for farthest and longest, and never for a distance.
9. After an update with many existing activities, Draf stays usable and shows medals and shields only when all are calculated. Closing Draf
   halfway loses nothing.
10. After an export and a restore on an empty phone, records and badges are the same.
11. Every switch hides exactly what it says, everywhere, survives a restart and brings the same back.
12. The image has records and badges only when their switches are on. Off leaves no gap, and with nothing below it there is no thin line.
    With a short name the records are in the corner, and with a long one above the badges. Without records there is no switch for them, and
    the same for badges. Nothing overlaps or is cut in both languages and each style of the image, also with nine badges, two rows of gear
    and labels and a description of four lines.
13. The screens look like the mockups, and fit on a phone of 320 wide and with large text.
14. A screen reader says the place, distance and time of each record and badge, and what the marks in the overview mean.

How it looks and how fast the first calculation is can only be checked by the owner on a phone.

## Open questions

None.
