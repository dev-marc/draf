# Intent: Version 1.3.8, a share menu with a view for the image and for the link

- **ID:** intent-030
- **Status:** approved
- **Date:** 2026-12-29
- **Approved by:** @dev-marc
- **Approval date:** 2026-12-29
- **Relevant ADRs:** [ADR 003](../../adr/adr-003-phone-first-storage.md),
  [ADR 008](../../adr/adr-008-shared-runs-on-azure.md),
  [ADR 012](../../adr/adr-012-runner-chooses-what-is-shared.md),
  [ADR 013](../../adr/adr-013-type-of-activity-is-always-shared.md), and
  [ADR 014](../../adr/adr-014-description-is-shared-by-choice.md)

Version 1.3.8 also has the names of the workflows from [intent-029](../intent-029-workflow-names/intent.md). The owner gives other small
changes for this version separately. Each is added here and approved before it is built.

## Problem

- The image and the link are on one long page, behind one share button.
- You only see the image after choosing and tapping "Create image". To change something, you have to go back.
- What you can choose is hidden in a panel.

## Desired outcome

You choose image or link right away. You see the image at once, and it follows what you choose.

## Affected users and systems

- Everyone who shares an activity from the app.
- The activity page, the screens for sharing, their texts and the app design.
- What can be shared, the file of the image, the page of a shared link, the API and stored activities do not change.

## Decisions

### Menu

- The share button on the activity page opens a menu with **Share image** and **Share link**, in the style of the menu next to it.

### Both views

- The titles are "Image" and "Link". At the top right is the same green button with the share icon: **Share**, in Dutch **Delen**. Title and
  button stay at the top while scrolling.
- All switches are always visible. The panel that opens and closes, and its summary, are gone.
- What you choose is remembered as now, and counts for both the image and the link. "Hide start and finish" is always on when a view opens.
- The back button of the phone returns to the activity. There is no separate "Back" button.

### Image

- The image is made as soon as the view opens, and takes the place of the map. The switches are below it.
- After a change, the image is made again by itself. Until it is ready, the old one is faded and sharing is off, so that nobody shares an old
  choice. With several changes in a row, only the last one counts.
- The map is only asked from OpenStreetMap again if the part of the map changes. With the map off, nothing is asked.
- If the map does not load, there is a message with "Try again". The switches stay, so the map can be turned off there.

### Link

- The route map stays, because it shows which part of the start and finish is hidden.
- The text about who can see the activity is right below the title, before the choices.
- Most switches are below the map, so a runner can share without having seen them. [ADR 012](../../adr/adr-012-runner-chooses-what-is-shared.md)
  has the name and date on at first because the runner sees the switches before sharing. The owner knows this and accepts it.
- **Share** makes the link and then opens the share menu of Android. The window "Your link is ready" is gone. The activity is online from that
  tap, also if the runner closes the share menu.
- If making the link fails, there is a message and the button works again. If the runner has left the view meanwhile, the share menu does not
  open. The link is then on the activity page, as now.
- When a link is online, the view shows only until when, with **Copy link** and **Remove link**. **Share** then shares that link. The
  switches are gone, because they do not change it. The same card on the activity page stays.

### In general

- No new packages and no costs. All new texts are in English and Dutch.
- The builder writes the release notes.

## Out of scope

- Other content or another look of the shared image or the page of a link.
- New screenshots for Google Play. The fifth shows the old image screen. The owner can supply a new one.

## Mockups

[app.html](designs/app.html). They show layout and style, not exactly how Android draws them.

## Acceptance criteria

1. The share button opens the menu, and each choice opens its own view. Nothing is uploaded or asked from OpenStreetMap by the menu.
2. The image appears without a tap, and has exactly what the switches say. Tests show that an old image cannot be shared after a change, also with
   quick changes in a row and when an earlier image is ready later.
3. With the map off, nothing contacts OpenStreetMap. A change that does not affect the map does not load it again.
4. If the map fails, the runner can turn it off in the same view and gets an image.
5. One tap on **Share** for a link makes one link, also when tapped twice, and opens the share menu once. A failure gives a message.
6. With a link online, the view shares, copies and removes that link.
7. "Hide start and finish" is on each time a view opens, and the last figure cannot be turned off.
8. Everything fits on 360 × 640 in both languages, and works with large text and a screen reader.

The share menu of Android, the speed of making the image and the real map can only be checked on a phone.

## Open questions

None.
