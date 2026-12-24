# Intent: One run analysis in TypeScript, with a page per activity

- **ID:** intent-009
- **Status:** approved
- **Date:** 2026-12-24
- **Approved by:** @dev-marc
- **Approval date:** 2026-12-24
- **Relevant ADRs:** [ADR 003](../../adr/adr-003-phone-first-storage.md), step 2

## Problem

Only the C# code can analyse a run. The app therefore shows no more than time and
distance, and the GPX test page has to send the file to a local server. ADR 003 wants
statistics on the phone and no processing on a server.

The interface is only in Dutch, while the owner now wants English as the default.

## Desired outcome

The analysis is written once in TypeScript. In the app, a runner opens an activity and sees
its figures, charts and route. The GPX test page does everything in the browser. The C#
analysis is gone. The app and the test page are in English.

## Affected users and systems

- Runners who use the Android app: start screen, a new page, stored distances and the
  language of all screens.
- The GPX test page, the local Docker setup, the .NET projects and the Android build checks.

## Decisions

### Page per activity in the app

- The list on the start screen becomes compact. Pressing an activity opens its own page.
  **Download GPX** moves from the list to that page. It cannot be opened while recording
  or paused.
- The page shows distance, time, moving time, pace, pace while moving, elevation gain and
  loss, the route, a pace chart, an elevation chart and splits per kilometre.
- **Time** leaves out pauses, as in the list. **Moving time** also leaves out standing still.
  Pace is time divided by distance. The website keeps its total time and total pace, which
  include pauses, because a GPX file does not say when the runner paused.
- The analysis uses the same points as the GPX export, so inaccurate points do not count.
- Without GPS points the page shows only the time and a message. Without elevation it shows
  dashes.

### Map

- The route is first drawn as a plain line. Below it are, in this order, a small switch
  **Always show map**, an explanation of what OpenStreetMap can see and a **Show map**
  button. The switch looks small but is as easy to press as other buttons.
- **Show map** loads the map for this visit to the page only. The switch is off by default,
  applies to all activities and can be changed in the same place.
- The choice is stored on the phone and is not part of a backup.
- If the map cannot load, the line stays, with a message and a button to try again.
- The app contacts only the OpenStreetMap map server, and only after this consent. Requests
  identify the app as Draf with its version and hold nothing about the runner. As
  OpenStreetMap requires, its name is visible on the map, viewed map images are cached on the
  phone and none are downloaded in advance.
- The map does not show the runner's current position.

### Distance

- While recording, the app shows the live distance. After stopping, the analysed distance is
  stored, and the list and the page both show it.
- Existing and restored activities are recalculated. Recorded GPS points never change. A
  restored activity can therefore show a slightly different distance than the backup holds.
- If the analysis fails, the live distance stays. Stopping, saving and restoring never depend
  on the analysis.

### Shared code

- The shared code is in `src/app/src/core/analysis/`, without React Native, Expo or browser
  code. The website imports it from there, without a package or npm link between the projects.
- It holds the calculation and the preparation of the charts and the route line. Reading GPX
  files stays in the website, with the browser's own XML reader.

### GPX test page

- The file is analysed in the browser and is not sent or stored. The look stays the same.
- Apart from the language, only the introduction changes, and the messages about the server
  and the file type disappear. The limit stays 20 MB.
- The map there still loads at once, with the existing explanation.

### Language

- The app and the GPX test page are in English for everyone, whatever language the phone or
  browser uses. This includes the backup screens, notification, permission messages and the
  names in new GPX files.
- Dates have the day first with a 24-hour clock, and numbers have a decimal point: 6.42 km.
- The Dutch texts are kept and stay complete, but cannot be selected. A test checks that both
  languages have the same texts.
- "Dutch first" changes to "English first" in `AGENTS.md`, the reviewer's instructions, the
  README and the design documents. New interface text is written in both languages.
- Existing backups, their password and stored activities keep working unchanged.

### Same results as C#

- **Exactly equal:** used and dropped points, segments, number of splits, missing values,
  start time, name and error code.
- **At most 0.1 apart:** distance in metres, time in seconds, pace in seconds per kilometre
  and elevation in metres, for the totals, every split and every point.
- The C# version analyses the existing test files and extra made-up ones. Its results are
  saved as reference files, which the TypeScript tests keep using.

### Removing the C# code

- Once the results are the same, `Draf.Processing`, its tests and the upload endpoint are
  removed in this pull request, in a separate commit.
- `Draf.Api` stays as an empty project that builds, for step 3. `docker compose up` starts
  only the website.

### Dependencies and permissions

Both packages are free and MIT-licensed, and approved by the owner on 2026-12-24:

| Dependency | Used for |
|---|---|
| `@maplibre/maplibre-react-native` | The map |
| `react-native-svg` | The charts and the route line |

- The app gets the `INTERNET` permission. ADR 003 allows this from the first online feature,
  if the app contacts nothing until the runner chooses it.
- MapLibre may also need `ACCESS_NETWORK_STATE`, which only tells whether there is a
  connection. Other new permissions are blocked.
- Both packages are tested first in a real Android build. If one fails, work stops and the
  owner chooses an alternative.
- The app becomes version 1.2.0. There are no costs.

## Exclusions

- Importing GPX files into the app, and deleting activities.
- Tapping points in the app's charts, and maps for offline use.
- A language choice in the app or on the website. The language of the shared run pages, which
  ADR 003 describes as Dutch, is settled in step 4.
- New statistics on the website, or a button there before the map loads.
- Publishing the GPX test page, shared run pages and other online features.

## Mockups

[Mockups of the start screen, the activity page and the GPX test page](designs/activity.html),
with a made-up run and map.

## Acceptance criteria

1. For every test file, TypeScript gives the same results as the saved C# results, by the
   rules above. The existing C# tests also exist in TypeScript.
2. A test shows that a run stored in the app and its exported GPX file give the same distance,
   moving time, elevation and splits, by the same rules.
3. The app and website use the same analysis files, and no copy exists.
4. Choosing a file on the GPX test page causes no request that contains the file or its
   contents. The page works without an API.
5. The list and the activity page always show the same distance and time, also after an
   update and after restoring a backup.
6. After an update, all activities and recorded points are unchanged, except for the distance.
   A failed analysis does not stop a run from being saved or restored.
7. Without consent, the app makes no network request. After **Show map** it contacts only
   the OpenStreetMap map server. The choice works as described, also after a restart.
8. Pauses are never drawn as a line on the route or the map, or connected in the charts.
9. The release build has only the permissions named above. The build check fails on others.
10. The page opens within 2 seconds for a two-hour run on the owner's phone.
11. The screens match the mockups and work with TalkBack. All text comes from the translation
    files and is in English, also on a phone set to Dutch. English and Dutch have the same
    keys.
12. No C# analysis or upload endpoint is left. The .NET project builds, and
    `docker compose up` starts the website.
13. The documentation no longer says that the app has no internet permission or cannot send
    anything.
14. The pull request contains the final manual test, with a checkbox per step.

## Manual test by the owner

The owner does this on their own phone before merging. Make a backup first, and install the
new APK over the current app.

| # | Do this | You should see |
|---|---|---|
| 1 | Open Draf after the update | All activities, in a compact list. Distances may differ slightly |
| 2 | Open a real run | The same distance and time as in the list, and believable figures, charts and route |
| 3 | Look at the route before pressing anything | A plain line, no map |
| 4 | Press **Show map**, go back and open the run again | First the map in the right place, then the plain line again |
| 5 | Turn on **Always show map**, restart Draf and open a run | The map loads at once |
| 6 | Turn on flight mode and open a run in an area you have not viewed | The line with a message; the rest works |
| 7 | Press **Download GPX** and open that file on the GPX test page | The same distance, moving time and splits |
| 8 | Look through the Backup screens, and make and restore a backup | English text everywhere, and nothing lost |
| 9 | Record a short run with a pause | Time without the pause, and no line across the pause |

## Risks

- It is not known whether version 1.1.0 has been tested on a phone. This version builds on
  its database and backups.
- OpenStreetMap gives no guarantee that its map server stays available. The map address is
  kept in one place, so it can be changed in a new version.
- MapLibre makes the APK larger. The pull request reports by how much.
- Very large GPX files can make the test page stop responding briefly. This is measured and
  reported.
- Intent-008 (branch `feat/project-website`), a project website,
  is being prepared at the same time. It also changes the README, and describes a Dutch app
  without internet permission. Whichever is merged second must be brought in line.

## Open questions

None.
