# Intent: Version 1.3, a privacy-first activity tracker

- **ID:** intent-025
- **Status:** draft
- **Date:** 2026-12-28
- **Approved by:** pending
- **Approval date:** pending
- **Relevant ADRs:** [ADR 003](../../adr/adr-003-phone-first-storage.md),
  [ADR 008](../../adr/adr-008-shared-runs-on-azure.md),
  [ADR 010](../../adr/adr-010-cloud-backup-with-one-password.md),
  [ADR 012](../../adr/adr-012-runner-chooses-what-is-shared.md), and the proposed
  [ADR 013](../../adr/adr-013-type-of-activity-is-always-shared.md), which must be accepted before the build starts

## Problem

- Draf is only for running. Someone who also walks or cycles cannot tell those activities apart.
- Draf shows only min/km, which does not suit cycling.
- Draf does not count movement faster than 36 km/h, so it misses distance in a fast descent on a bike.
- The app and website speak of runs and runners everywhere.

## Desired outcome

Draf 1.3.0 records five types of activity, with the figures that suit each type. Draf presents itself as "The privacy-first
activity tracker". The domain stays `draf.run`.

## Affected users and systems

- Everyone who uses Draf, people who open a shared link, and visitors of the website.
- The app with its recording, storage, GPX files, exports and cloud backup, the page of shared links, the website, the style
  guide and the documentation.
- The API, the Azure template and the encryption do not change.

## Decisions

### Types

| English | Dutch | Unit | Fastest speed that counts | Last word of the name |
|---|---|---|---|---|
| Road running | Hardlopen | min/km | 36 km/h | Run |
| Trailrunning | Trailrunning | min/km | 36 km/h | Run |
| Walking | Wandelen | min/km | 36 km/h | Walk |
| Cycling | Fietsen | km/h | 100 km/h | Ride |
| Mountainbiking | Mountainbiken | km/h | 100 km/h | Ride |

- Each type has its own icon, drawn for Draf in the existing style.
- The type is chosen after **Go**, before **Start**. The last used type is already chosen; the first time that is Road running.
  It cannot be changed during a recording or a pause.
- All existing activities become Road running, also from an older export, cloud backup or an unfinished recording. Their
  figures and names stay the same.

### Changing the type afterwards

- The activity page shows the type with a button to change it.
- Draf then calculates the distance, moving time, splits and charts again from the recorded points, with the limit of the new
  type. The distance can change a little. The recorded points never change, so changing the type back gives the old figures.
- The type and the new figures are saved together. If that fails, everything stays as it was and Draf says so.
- The type chosen for the next recording does not change.

### Names

- A name from Draf ends with the word of its type, and changes along: "Morning Run" becomes "Morning Ride". The first word
  stays. These names are the same in English and Dutch.
- A name that someone chose never changes.

### Pace and speed

- Cycling and mountainbiking show km/h, in Dutch km/u, with one decimal, wherever the other types show min/km: the list,
  Statistics, the activity page, the chart, the splits and sharing. Splits stay per kilometre.
- The names are "Moving speed" and "Average speed", in Dutch "Beweegsnelheid" and "Gemiddelde snelheid". The share option is
  then "Moving time and speed".
- The recording screen and the notification still show only time and distance.

### Overview and Statistics

- Each row in the list starts with the icon of its type. Screen readers get the name of the type.
- Statistics has one block for each type with activities in that month: icon, type, number of activities, distance, moving time
  and moving pace or speed. The type with the longest distance comes first. There is no overall total.
- The list of activities stays below the blocks. A month without activities shows only the existing message.

### Sharing

- The image always shows the icon, and the page of a link always shows the icon and the type, as ADR 013 describes. There is no
  switch. The share screen says so.
- With the name, date and time off, the strip at the top of the image stays, with only the icon.
- Links that are already online do not change, also not after changing the type.

### Files and backups

- The type is in GPX files, exports and the encrypted cloud backup. After a change, Draf uploads that activity again. It does
  not count as missing from an export.
- Older versions of Draf can still read new exports and backups, but ignore the type. A type that Draf does not know becomes
  Road running.
- Restoring does not change the type of an activity that is already on the phone.

### Go button

A rocket replaces the runner.

### Wording

- The slogan is "The privacy-first activity tracker", in Dutch "De privacy-first activity tracker".
- The main heading of the website is "Your activity stays yours", in Dutch "Jouw activiteit blijft van jou".
- The app, the website, the page of shared links, the README and the preview images speak of activities instead of runs, and of
  "you" instead of the runner.
- The website names the five types. The privacy page says that the type is stored, and always shared.
- The photo of the owner and its caption stay, as do the names from Draf and `draf.run`.

### In general

- Everything ships in one pull request. `SERIES` becomes `1.3`, so merging it releases `1.3.0`.
- There are no new dependencies or costs. ADR 013 is the only new decision about architecture.

## Out of scope

- Other types, and recognizing the type automatically.
- Choosing units, such as miles.
- The app icon.
- The local test dashboard for GPX files, which keeps showing min/km.
- Renaming "run" in code, stored data and file formats, which nobody sees and older versions depend on.

## Mockups

- [App and shared page](designs/app.html): the icons, the start screen, choosing and changing the type, Statistics, the activity
  page and sharing.
- [Homepage in English](designs/home-en.html) and [in Dutch](designs/home-nl.html).

## Acceptance criteria

1. Each type can be chosen before Start, and the last used type is chosen the next time, also after closing the app.
2. A ride at 60 km/h counts in full as Cycling or Mountainbiking, during the recording and on the activity page.
3. Changing the type calculates all figures again. Changing it back gives the old figures. Recorded points do not change.
4. After updating from 1.2.1, all activities are Road running with the same figures and names. All settings, links and backups
   are kept.
5. The type is still there after restoring an export or cloud backup on another phone. A file from an older version gives Road
   running.
6. Cycling and mountainbiking show km/h or km/u and never min/km. The other types show min/km and never km/h.
7. Statistics shows a block only for types with activities in that month, in order of distance, without an overall total.
8. A name from Draf follows the type. A chosen name does not.
9. Every new image and link shows the icon, also with all optional parts off. Links from before 1.3 still open.
10. The Go button shows a rocket.
11. The new slogan and heading are used everywhere, in both languages. "Run" and "runner" no longer describe activities in
    general in the app, on the website or on the page of shared links.
12. The type and the units are clear with a screen reader. No page of the website is wider than a screen of 320 px.

A real ride, and an update over 1.2.1 on a real phone, can only be checked by the owner.

## Open questions

- None.
