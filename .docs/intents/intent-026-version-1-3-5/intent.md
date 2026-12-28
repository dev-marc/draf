# Intent: Version 1.3.5, a live recording screen and two new types

- **ID:** intent-026
- **Status:** approved
- **Date:** 2026-12-28
- **Approved by:** @dev-marc
- **Approval date:** 2026-12-28
- **Relevant ADRs:** [ADR 003](../../adr/adr-003-phone-first-storage.md),
  [ADR 005](../../adr/adr-005-build-and-sign-in-github-actions.md),
  [ADR 012](../../adr/adr-012-runner-chooses-what-is-shared.md), and
  [ADR 013](../../adr/adr-013-type-of-activity-is-always-shared.md)

## Problem

- While recording, Draf shows only time and distance. You cannot see where you are or how fast you go.
- Draf has no type for running with exercises in between, or for swimming outdoors.

## Desired outcome

Draf 1.3.5 shows a live map, current speed and average speed while recording, in the style of the share image. It adds the types
Bootcamp and Outdoor swimming.

## Affected users and systems

- Everyone who records with Draf, people who open a shared link, and visitors of the website.
- The recording screen, analysis, sharing, the page of shared links, the website, the release script and the documentation.
- The API, the Azure template, the encryption and the way positions are recorded do not change.

## Decisions

### Types

| | Bootcamp | Outdoor swimming |
|---|---|---|
| Dutch | Bootcamp | Buitenzwemmen |
| Meaning | Running with exercises in between | Swimming outside a pool |
| Pace | min/km | min/100 m |
| Splits | 1 km | 500 m |
| Fastest speed that counts | 36 km/h | 10 km/h |
| Slowest speed that counts as moving | 1.8 km/h, like the other types | About 0.9 km/h |
| Last word of the name | Bootcamp | Swim |

- Bootcamp follows the rules of Road running. Exercises on the spot usually count as standing still: they are in the total time and
  average pace, but not in the moving time and moving pace.
- For Outdoor swimming, the detection of standing still is adjusted to the lower speed. Floating along with a current can therefore
  count as swimming.
- Outdoor swimming shows min/100 m wherever other types show min/km or km/h. Distance stays in km with two decimals.
- Both types have their own icon and work everywhere the other types do: choosing and changing the type, names, the list, Statistics,
  sharing, GPX files, exports and the cloud backup.
- Nothing changes for the five existing types and their activities.
- Versions of Draf before 1.3.5 show the new types as Road running.

### Recording screen

From top to bottom:

1. A strip with the icon and name of the type, the status of GPS or "Paused", and the map switch.
2. The map over the full width, with the lime line below it.
3. Distance and time, and below them the current and average pace or speed. All four are equally important, so they have the same size.
4. The buttons, as now.

The screen before Start has the seven types in two rows. It has no map.

All text on both screens is white, also the status of GPS. The exceptions are the Draf logo, dark text on a lime button and the
credit on the map. The owner chose this and the equal sizes on 28 December 2026, after seeing the first version.

### Current and average

- Both use the unit of the type.
- **Current** is calculated over the last 15 seconds. It shows a dash when standing still, when paused and without GPS.
- **Average** is the distance divided by the recorded time, without pauses: the same calculation as the average on the activity page.
- The notification still shows only distance and time.

### Map

- The switch starts as the existing map setting and counts only for this recording. It does not change the setting. If Android closes
  the app during a recording, the switch follows the setting again.
- With the map off, Draf asks nothing from OpenStreetMap. In the place of the map it says that the map is off, so that the layout
  always stays the same. The owner chose this on 28 December 2026, instead of larger figures without a map.
- The map follows you, with north up. A lime arrow with a dark edge points in the direction you move, and keeps its last direction
  when you stand still.
- The recorded route is on the map with its start. Pauses are not connected.
- After moving or zooming, the map stops following until you tap "Follow me".
- If the map cannot be loaded, the arrow and route stay on a plain background with a short message. Recording never depends on
  the map.
- The map stays visible during a pause.
- OpenStreetMap can see the IP address and the area in view, now also during an activity. The explanation of the setting and the
  privacy page say so.

### Screen stays on

- Only while recording with the map on and Draf visible. With the map off or during a pause, the setting of the phone applies.
- The power button still turns the screen off, and recording goes on.

### Image for social media

Added at the request of the owner on 28 December 2026, who approved the mockup the same day.

- All text is white, also the labels, the date and the line at the bottom. The exceptions are the Draf logo and the credit on the map.
- All figures have the same size, smaller than before, with their unit small behind them. At most three are next to each other, in this
  order: distance, moving time, moving pace or speed, elevation gain, total time, average pace or speed.
- The map gets the space that is left. What can be shared and the page of a shared link do not change.

### In general

- One new direct dependency: `expo-keep-awake`, which is free and already part of Expo. There are no costs and no new ADR.
- The release is 1.3.5. `scripts/version.mjs` gets a lowest patch number, so 1.3.1 to 1.3.4 are skipped and 1.3.6 follows.
- The website, privacy page and README name the seven types. The row of icons on the homepage gets the two new ones.
  The example of the recording screen there shows the new layout, as the owner asked on 28 December 2026.

## Out of scope

- Turning the map with the direction, choosing what the screen shows, and maps for use without internet.
- Swimming in a pool, stroke counts, and recognizing exercises.
- Better GPS under water. The phone must stay above the water, for example in a swim buoy.

## Mockups

- [Icons and app screens](designs/app.html)
- [Image for social media](designs/social.html)

## Acceptance criteria

1. Bootcamp and Outdoor swimming can be chosen, changed, shared, exported and restored like the other types.
2. Outdoor swimming shows min/100 m and splits of 500 m in the app and on the page of a shared link, and never min/km or km/h.
3. A steady swim at 4:00 /100 m counts in full as moving. GPS jumps faster than 10 km/h do not count.
4. The figures of activities with the existing types do not change.
5. The recording screen shows the current and average pace or speed in the unit of the type. The average matches the activity page
   directly after stopping, apart from rounding.
6. Current shows a dash when standing still, when paused and without GPS.
7. With the map off, nothing is asked from OpenStreetMap, also not after an earlier activity with the map on.
8. The arrow follows the position and direction. After moving the map, "Follow me" returns to the position.
9. Without internet, recording goes on and the arrow and route stay visible.
10. The screen stays on only while recording with the map on. After a pause, turning the map off or stopping, it can turn off again.
11. The recording screen fits a phone of 360 × 640 in both languages, and works with a screen reader.
12. The next release is 1.3.5, and the one after it 1.3.6.
13. The image for social media has only white text besides the logo and the credit, and at most three figures of the same size in a row,
    whatever the runner chose. Nothing overlaps.

A real activity and a real swim, battery usage, and the screen staying on can only be checked by the owner on a phone.

## Open questions

- None.
