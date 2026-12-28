# Intent: Version 1.3.6, descriptions, one edit window and a map before Start

- **ID:** intent-027
- **Status:** approved
- **Date:** 2026-12-28
- **Approved by:** @dev-marc
- **Approval date:** 2026-12-28
- **Relevant ADRs:** [ADR 003](../../adr/adr-003-phone-first-storage.md),
  [ADR 010](../../adr/adr-010-cloud-backup-with-one-password.md),
  [ADR 012](../../adr/adr-012-runner-chooses-what-is-shared.md),
  [ADR 013](../../adr/adr-013-type-of-activity-is-always-shared.md), and
  [ADR 014](../../adr/adr-014-description-is-shared-by-choice.md)

## Problem

- You cannot write anything about an activity besides its name.
- Name and type each have their own edit button, and sharing, downloading and deleting are at the bottom of a long page.
- The screen before Start shows a time and distance of zero, but not where you are.
- The map switch is in several places, next to the setting.
- The share menu of Android opens before you have looked at the image.

## Desired outcome

Draf 1.3.6 has descriptions, one window to edit an activity, its actions at the top of the page, and a map before Start.

## Affected users and systems

- Everyone who uses Draf, and people who open a shared link.
- The activity page, recording screen, sharing, storage on the phone, exports, cloud backup, GPX files, the page of shared links, the
  website and the documentation.
- The API, the Azure template, the encryption and the way positions are recorded do not change.

## Decisions

### Description

- Optional, at most 500 characters. Line breaks are kept, except in the image. An empty description is the same as none.
- On the activity page it is below the title. It is not in the list of activities.
- It is saved in exports, the cloud backup and GPX files. Older versions of Draf can still read these files and ignore it. A
  description in a file that is wrong or too long never costs the activity.
- Sharing follows ADR 014: its own switch, on at first. The page of a shared link shows all of it. The image shows at most four lines below
  the title, with dots when there is more. It takes only the lines it needs, and the map gets the rest. Without a description, or with the
  switch off, the map gets all of that space.
- Existing links do not change when an activity is edited.

### Activity page

- The top row has the Draf logo at the left and three buttons at the right, like the list of activities, on every screen size: edit, share
  and a menu. The menu opens a list with download and delete, with icon and text.
- Below that row are the icon of the type and the title. Then come the date and time, and the description.
- The name of the type is no longer on the page. It is in the edit window, and a screen reader reads it at the icon.
- The buttons at the bottom, the card of the type and the separate edit buttons for the name and type go.
- Edit opens one window with the type, name and description, and one Save button. Either everything is saved or nothing.
- Without GPS points, share and download are disabled. Deleting still asks for confirmation.

### Map

- The map switches on the activity page and recording screen go. The map is on through Settings, or through "Show once".
- With the map off, the activity page shows the route on green, with "Show once" and a link to the map setting. The screen before Start
  shows a green area with the same two options. During a recording there is only "Show once".
- "Show once" counts for this visit to the activity, or for this recording. Before Start it also counts for the recording that follows.
  It does not change the setting. If Android closes the app during a recording, the setting applies again.
- Going back from Settings returns to the activity or the screen before Start. If the map was turned on there, it shows at once.
- With the map on in Settings, it cannot be turned off for one recording. The screen then stays on while recording, as now.
- With the map on, the activity page no longer says what OpenStreetMap can see. That text is there when the map is off, next to the choice
  to turn it on, and stays in Settings and on the privacy page. The credit on the map stays, because OpenStreetMap requires it.
- The map switch in "What you share" stays.

### Recording screen

- Before Start, from top to bottom: the type and GPS status, the map, the types, and Start. The time and distance of zero go.
- After Start, the figures take the place of the types. The rest of the screen does not change.
- After stopping, the page of that activity opens. Going back from there shows the list.
- With the map on, OpenStreetMap can see the IP address and the area in view already before Start. The explanation of the setting and
  the privacy page say so. Without the map, Draf asks nothing from OpenStreetMap.

### Share image

- The share menu no longer opens by itself. When the image is ready, it is shown with the buttons "Share image" and "Back". Back returns
  to what you share, with the choices as they were.

### Package name

Added at the request of the owner on 28 December 2026, after the approval.

- The package name of the Android app changes from `nl.draf.app` to `run.draf.app`.
- Android sees this as another app. Draf 1.3.5 and older do not update to it: the new version is installed next to the old one, without
  the activities. Runners move them with an export or the cloud backup, and only then remove the old app.
- The install page does not explain this: the owner decided that this is not necessary. The signing key does not change.
- The app in the Play Console must be made with the new name. A package name cannot be changed there.

### In general

- No new dependencies and no costs. Stored activities stay as they are and get an empty description.
- All texts are in English and Dutch. The privacy page and README are updated where they describe this.
- The example of the recording screen on the website gets the new layout, in English and Dutch. The other examples there show nothing that
  changes.
- The release is 1.3.6.

## Out of scope

- Writing a description during or directly after a recording, searching in descriptions, and links or formatting in them.
- Changing links that are already online.

## Mockups

- [App, image, page of a shared link and website](designs/app.html)

## Acceptance criteria

1. A description can be added, changed and removed. It takes at most 500 characters and is still there after a restart.
2. After an export or cloud backup and a restore, the description is the same. The GPX file has it, with special characters intact.
3. An older export without descriptions can still be restored.
4. With the switch on, the link page shows the full description and the image at most four lines. With it off, it is not in the data of
   the link. Links from before 1.3.6 still work.
5. If saving in the edit window fails, nothing has changed and a message says so.
6. Edit, share and the menu are in the top row next to the logo, and download and delete are in the menu, also with a long name and large text. All
   work with a screen reader.
7. With the map off, nothing is asked from OpenStreetMap on the activity page, before Start and during a recording, until "Show once".
8. "Show once" does not change the setting, and is not on for the next activity or recording.
9. Going back from Settings returns to the same activity or to the screen before Start.
10. The screens before Start and while recording fit a phone of 360 × 640 in both languages.
11. After an image is made, the share menu opens only after tapping "Share image".
12. With the map on, the activity page shows only the credit of OpenStreetMap, not the text about the IP address.
13. The website shows the recording screen without the map switch, in both languages.
14. The next release is 1.3.6.
15. The built app has the package name `run.draf.app`.
16. After stopping, the page of the new activity opens, and back goes to the list.

A real recording and sharing to other apps can only be checked by the owner on a phone.

## Open questions

- None.
