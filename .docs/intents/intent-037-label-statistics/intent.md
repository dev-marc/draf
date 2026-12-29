# Intent: Statistics by type, gear and label, in version 1.4.1

- **ID:** intent-037
- **Status:** draft. A first version, only for labels, was approved on 2026-12-29. The owner then asked for the same page for types and gear,
  a chart and a filter on time
- **Date:** 2026-12-29
- **Approved by:** -
- **Approval date:** -
- **Relevant ADRs:** [ADR 003](../../adr/adr-003-phone-first-storage.md) and
  [ADR 016](../../adr/adr-016-one-branch-per-version.md). No new ADR
- **Builds on:** [intent-034](../intent-034-version-1-4-1/intent.md) (labels) and [intent-035](../intent-035-gear/intent.md) (gear and the
  statistics menu)
- **Mockups:** [app](designs/app.html)

## Problem

Runners can label activities from 1.4.1, but cannot see how far and how long they went with a label. A type is only shown one month at a time,
and gear only has a total.

## Desired outcome

A type, a piece of gear and a label each have the same page: a total, a chart, and the distance and time by month or calendar week with the
activities behind them, for the time and type that the runner chooses.

## Affected users and systems

- Everyone who uses Statistics.
- Statistics, the choices that the app remembers, store images if they show Statistics, release notes and documentation.
- Stored activities, exports, the cloud backup, GPX files, shared images, the API and the way activities are recorded do not change.

## Decisions

### Menu and lists

- The statistics menu gets a third page, "Labels". Back goes from a detail page to its list, and from there to the menu.
- The three lists look the same: an icon and the name, and below it the kilometres of all time in green with one decimal and the number of
  activities. There is no time or pace. The longest distance comes first. A tap opens the detail page.
- **Distance and time** becomes a list of the types that have activities. It replaces the page with one month at a time, with its arrows and
  swiping.
- **Gear** gets these smaller rows, with the kind beside the name. The starting distance is still in the kilometres, but is only named on the
  detail page. A tap opens that page, no longer the window to change it.
- **Labels** shows the labels that have activities. Hidden labels come last, below a heading "Hidden", in the
  same order. Labels without activities are not in the list. Without any label in use, a short text says how to add one.

### Detail page

- From top to bottom: the choice between month and week, the filters, the total, the chart, and the months or weeks.
- The first time it shows months. Draf then remembers the last choice, for all detail pages and after a restart. It stays on the phone and is
  not in a backup.
- Each month or week shows the distance, moving time, pace or speed, and number of activities. The newest comes first, and empty ones are skipped.
- All are closed at first. A tap opens or closes one, and several can be open. An open one shows its activities below it,
  newest first, in exactly the same rows as the list of activities.
- A tap on an activity opens it. Back from there, the page is as the runner left it: the filters, what is open and the place on the page.
- If an activity is changed or deleted meanwhile, the figures follow. If the chosen type no longer occurs, the filter goes to "All". If
  a type or label has no activities left, its list shows instead.
- The total, months and weeks have the pace or speed. The whole page uses one unit, that of the chosen activities: min/km, min/100 m or km/h.
  If they have different units, such as running and cycling, it is the speed in km/h.
- A page of gear has a button "Edit", which opens the window to change or delete it. Below the total is a line with the starting distance and
  the kilometres including it, always of all time. Gear without a starting distance does not have that line. After deleting, the list shows.
  Gear without activities has its page, with a text instead of figures.

### Filters

- They are two small dropdowns side by side. A closed one shows a short text, such as "12 months", and an open one the full text. One alone is as
  wide as the page.
- Both apply to the total, chart, months or weeks and activities. They work together.
- **Period:** "This year", "Last 12 months", "Last 5 years" and "All". The last 12 months are this month and the 11 before it, and the last 5
  years are this month and the 59 before it. A week that is partly outside the period only counts the activities inside it.
- **Type of activity:** only there if the activities have two or more types. It has "All" and the types that occur. A page of a type never has it.
- Both are on "All" each time a page is opened from its list, so that the total is the same as in the list.
- Without activities for the chosen filters, a text says so. The filters stay.

### Chart

- One chart with two lines, for each month or week: the distance, solid and green, with kilometres at the left, and the moving time, dashed and
  white, with hours at the right. Both scales start at 0.
- It runs from the start of the chosen period to now, and with "All" from the first activity. Months or weeks without activities are 0.
- Points are drawn as dots if there are at most 24.
- A tap shows the month or week with its distance and time above the chart.
- A screen reader reads a short description. The figures themselves are in the months or weeks below.

### Figures

- In the total, months and weeks, the distance, moving time, and pace or speed are side by side in the same columns, in white and
  equally large, without names above them. Figures that do not fit, such as on a phone of 320 wide, become smaller together.
- The pages are compact: little space between and in the parts, and a low chart. What can be tapped stays at least 48 high.
- The rows of activities stay as they are in the list of activities, with the distance in green.
- The time is the moving time. Activities without a known moving time do not add to it. If it is not known for any, there is a dash.
- An activity with several labels counts fully for each of them.
- An activity belongs to the month or week in which it started, on the clock of that place.
- Weeks are ISO weeks: from Monday to Sunday, in both languages. A week around New Year is one week. A week shows its number and dates.

### In general

- No new dependencies and no costs: the chart uses `react-native-svg`, like the other charts.
- All texts are in English and Dutch.
- The release is 1.4.1.
- This replaces the parts of intent-035 about "Distance and time" and about tapping gear in Statistics.

## Out of scope

- Comparing periods, and choosing a period with your own dates.
- Statistics of activities without a label or gear.
- Filters in the lists.
- Managing labels in Statistics.

## Acceptance criteria

1. The menu opens the three lists, with the right totals and order. Back always goes one step up.
2. Hidden labels are last, below "Hidden". Labels without activities are missing. Without labels in use, the explanation shows.
3. The months, and the weeks, add up to the total, with every combination of filters. With both on "All", the total is that of the list.
4. Activities on 31 December 2025 and 4 January 2026 are both in week 1, "29 Dec 2025 – 4 Jan 2026". 28 December 2026 is in week 53.
5. A run that starts on Sunday at 23:30 on the local clock is in the week that ends that day, also if the phone is now in another time zone.
6. On 29 December 2026, "Last 12 months" starts on 1 January 2026 and "Last 5 years" on 1 January 2022. On 15 March 2026, "This year" starts on
   1 January 2026 and "Last 12 months" on 1 April 2025.
7. Opening a month or week shows exactly the activities that match the page and the filters in it.
8. The filter on type is missing with one type.
9. The choice of month or week survives a restart and applies to every detail page. The filters are on "All" when a page is opened again.
10. Back from an activity, the filters, the open periods and the place on the page are the same.
11. The points of the chart match the figures of the months or weeks, and empty ones are 0. One month or week, and 5 years of weeks, also work.
12. Gear can be added, changed and deleted from Statistics. Its total with the starting distance is that of the list, whatever the filters are.
13. Without a known moving time, there is a dash. With some known, only those are added. The pace or speed only counts activities with both a
    distance and a known moving time.
14. The screens look like the mockups, also with a label of 20 characters on a phone of 320 wide.
15. All controls work with a screen reader, which says what is chosen and whether a month or week is open.

## Open questions

None.
