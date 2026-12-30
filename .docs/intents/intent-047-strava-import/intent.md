# Intent: Import activities from Strava (beta), in version 1.4.2

- **ID:** intent-047
- **Status:** approved
- **Date:** 2026-12-30
- **Approved by:** the owner, with two changes that are in this text: only Dutch for now, and called a beta
- **Approval date:** 2026-12-30. On the same day, after trying it, the owner added recognising mountain biking by the bike and name, and choosing the type in the preview
- **Relevant ADRs:** [ADR 003](../../adr/adr-003-phone-first-storage.md), [ADR 010](../../adr/adr-010-cloud-backup-with-one-password.md),
  [ADR 016](../../adr/adr-016-one-branch-per-version.md) and [ADR 020](../../adr/adr-020-images-stay-off-the-server.md). No new ADR.
- **Mockups:** [settings, explanation, preview, confirmation, progress and result](designs/app.html)

## Problem

Runners who come from Strava have years of activities there. Draf cannot read them, so their history, statistics and gear start at zero.

## Desired outcome

A runner chooses the zip that Strava provides, sees what is in it, chooses what to take along, and has those activities in Draf. Everything happens on
the phone.

## Affected users and systems

- Everyone who has a Dutch export of Strava and uses Draf in Dutch.
- The settings, a new page, the storage of the app, and a small new Android module.
- The Project Website, which now lists this as a plan, the privacy page, store texts and images, release notes and documentation.
- The API, the format of exports and the format of the cloud backup do not change.

## What the export contains

Found in one real export, in Dutch, of 3428 activities. No data from it is in this repository.

- `activities.csv` has one row per activity, with a unique ID. The names of columns, dates and types are translated by Strava. Some column names occur twice.
- The column with tags is always in English, such as `offroad|running|race`, but is empty for some activities.
- Routes are GPX, TCX or FIT files, most of them compressed again as `.gz`. TCX files can start with spaces.
- 370 activities have no GPS: 174 have no file, and 196 have a file without points.
- Shoes without a name are written with their brand and model, such as `Brand Model (2026)`.
- There is no time zone. Dates are in UTC.

## Decisions

### The file

- **Beta, only in Dutch.** The row in the settings is only there while Draf is in Dutch, and says "Bèta". So does the page. English follows later: Strava does
  not give the owner a new export now, so it cannot be checked with a real file.
- The zip as Strava provides it, one at a time. A zip in which everything is in one folder works too. With an export in any other language, and with any other
  zip, the runner gets a clear message and nothing changes.
- Draf only reads `activities.csv`, the routes and the photos. `activities.csv` already says which gear is a bike, so `shoes.csv` and `bikes.csv` add nothing.
  It ignores comments and everything else.

### The steps

1. **Explanation.** Settings gets a row "Importeren uit Strava" below Export. The page tells how to get the export, and advises to export from Draf first: if the
   import turns out wrong, the runner can remove Draf, install it again and restore that export. It says that settings are not in an export, that the
   password of the cloud backup must be kept, and that the cloud backup may already contain the imported activities. It is advice: the runner can go on without it.
2. **Preview.** How many activities will be added, how many are skipped and why, how many photos, and how much storage is needed. Below that are three lists with
   checkboxes, all checked at first:
   - types, one row per type in Strava, with the type in Draf. Unchecked: these activities are not imported. The icon in the row opens a window to choose
     another type in Draf for all activities in it;
   - gear, as new or existing. Unchecked: the activities come without this gear;
   - labels, as new or existing. Unchecked: the activities come without this label.

   The numbers follow the chosen types. Without any activity to import, the button is off.
3. **Confirmation**, which says that the import cannot be undone in one go.
4. **Progress**, with Cancel. The screen stays on.
5. **Result:** added, skipped and failed, and the photos that failed. It advises to make a new export.

- Until the confirmation, nothing on the phone changes and the runner can always go back.
- After Cancel, an error, or when Android closes Draf, nothing is added: no activities, gear, labels or photos. Everything appears at once at the end.
- Draf refuses before the start when there is too little free storage.

### Types

| Strava | Draf |
|---|---|
| Run | Running |
| Run with the tag `offroad`, and Trail Run | Trail running |
| Ride and the other types of cycling, including E-Bike Ride | Cycling |
| Ride with the tag `offroad`, Mountain Bike Ride and E-Mountain Bike Ride | Mountain biking |
| Walk and Hike | Walking |
| Swim | Swimming |
| Everything else, such as Workout, Weight Training and Football | Other |

Strava can leave out that a ride was a mountain bike ride: in the export above, older rides do not have the tag `offroad`. So a Ride also becomes
Mountain biking when:

- its name has a word that starts with MTB, ATB, mountainbike or mountain bike; or
- it was on a bike of which more than half of all activities are mountain biking by the table above or by such a name.

E-Bike Rides and Gravel Rides stay Cycling, also with that tag or name. An ordinary ride on a mountain bike then becomes Mountain biking too. These rides have their own row in the preview.

### Labels

- `race` and `recovery` become the standard labels Race and Recovery. `commute`, `long_run`, `workout`, `with_pet` and `for_a_cause` become
  "Woon-werkverkeer", "Lange duurloop", "Workout", "Met huisdier" and "Voor een goed doel".
- Any other tag becomes a label with its own text. Tags that only tell the type (`running`, `riding`, `e_riding`, `offroad`) do not.
- An existing label is used when only capitals differ, as everywhere in Draf. The maximum of three labels per activity stays.

### Gear

- The name is the one that Strava gives with the activity. Several spaces become one, as when a runner types a name.
- Existing gear is used only when the name is exactly the same, including capitals. Hidden gear counts too, and stays hidden.
- New shoes get the kind Shoes. A new bike becomes a Mountain bike when more than half of its activities are mountain biking, and otherwise a Bike. A type that the runner
  chooses in the preview counts for this.
- New gear starts at 0 km. Gear without activities is not made. An activity with only an ID of its gear gets none.
- The starting distance of existing gear does not change. If it already includes the kilometres from Strava, they count twice; the preview says so when existing
  gear has a starting distance.

### Activities

- **With GPS:** Draf keeps every point of the activity, and calculates distance, moving time, splits and elevation itself, so figures can differ slightly from Strava.
- **Without GPS:** the distance and elapsed time come from `activities.csv`. There is no map, chart or moving time. They count in the statistics and for gear.
  The page of an activity now also shows the distance when there are no GPS points.
- **Cropped to the times of Strava:** the file still has the whole route when an activity was cropped or split in Strava. Draf leaves out the points of more than
  10 seconds before the start or after the elapsed time in `activities.csv`. All other points stay. When only the start time was changed in Strava, a part of the
  route can be lost without a message. The owner chose this on 2026-12-30, after a test with the real export.
- A break in a route starts a new part, so that no line is drawn through it: where the file marks one that takes more than 3 seconds, and everywhere after more
  than 2 minutes without points.
- The name and description are kept, up to the limits of Draf: 60 and 500 characters.
- Times are shown in the time zone of the phone, with summer or winter time of that day.
- A damaged route costs only its own activity, which counts as failed.
- Heart rate, cadence, power, calories, weight, weather, effort and private notes are not imported.

### Photos

- The first three photos of an activity, in the order of Strava, reduced to at most 1600 pixels. Videos are skipped and do not count. Captions are not imported.
- A damaged photo never costs the activity.

### Duplicates

- An activity that was imported before is recognised by its ID in Strava and skipped. Changes made in Draf stay.
- An activity is also skipped when more than half of the shorter one falls in the same time as an activity that was not imported from Strava.
- An imported activity that was deleted in Draf returns with a next import.

### After the import

- Imported activities count as not yet in an export.
- When the cloud backup is on, they are uploaded as usual, without photos, at most 1000 a day. The limit of 1 GB per backup stays. By estimate, an export of
  this size comes close to it. Beyond it, new activities are not in the cloud backup.

### In general

- No new packages, no costs, and no contact with Strava or any server.
- An own Android module unpacks `.gz` with what Android has. Own TypeScript code reads GPX, TCX and FIT, with limits against damaged and hostile files.
- Work is done on `v1.4.2/strava-import`, with a pull request to `v1.4.2/main`.

## Out of scope

- Exports in English and other languages.
- A connection with Strava, and importing separate GPX, TCX or FIT files.
- Undoing an import with one button.
- New types of activity, and choosing another type for a single activity during the import.
- A smaller way to store points. The export above needs about 870 MB for 8.4 million points, plus its photos. The owner chose to keep all points.

## Acceptance criteria

1. The row is in the settings when Draf is in Dutch, and not when it is in English. A Dutch export works. Another language, another zip and a damaged zip each
   give a message, and change nothing.
2. Each type, tag and kind of gear follows the tables above, also when an activity has no tags.
3. Unchecking a type, gear or label, and choosing another type, have the effect above, and the numbers in the preview match the result.
4. Going back, Cancel, a full storage and closing Draf halfway leave the phone as it was, without leftover files.
5. GPX, TCX and FIT files, with and without `.gz`, give the right times, places, heights and breaks. Files with leading spaces and without height work.
6. An activity without GPS has the distance and time of Strava, and counts in the statistics and for its gear.
7. A damaged or far too large route or photo does not stop the import.
8. A second import of the same file adds nothing. A newer export adds only what is new. An activity that was also recorded with Draf is not added twice.
9. An activity gets at most three photos, in order, without videos.
10. An export and the cloud backup of imported activities can be restored.
11. A screen reader can read and change every checkbox and type. The texts are in both translation files, although the English ones do not show yet.
12. No real data from Strava is in the repository.
13. The Project Website says that this is a beta for Dutch exports and that English follows, and the privacy page explains it.

The owner checks on a phone: the import of the real export, how long it takes, and whether Draf stays fast with that many activities. Before that, the real
export is read on the computer with the same code, and only totals are reported.

## Open questions

None.
