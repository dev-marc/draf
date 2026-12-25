# Intent: Show the map on the share screen

- **ID:** intent-019
- **Status:** approved
- **Date:** 2026-12-25
- **Approved by:** @dev-marc
- **Approval date:** 2026-12-25
- **Relevant ADRs:** [ADR 003](../../adr/adr-003-phone-first-storage.md),
  [ADR 008](../../adr/adr-008-shared-runs-on-azure.md)

## Problem

The share screen from [intent-018](../intent-018-share-run/intent.md) draws the route as a line
without a map, so a runner cannot easily see which streets others will see. Who can open the
link, and for how long, is only at the bottom. The explanation of hiding the start and finish
talks about where the runner lives, which the owner does not want.

## Desired outcome

The runner first reads who can see the run and that sharing can be stopped, and then sees on a
map exactly what is shared. OpenStreetMap is contacted only after the runner agreed.

## Affected users and systems

- Runners who share a run with the Android app: the activity page and the share screen.

## Decisions

### Order and text

- The text about the link moves from the bottom to the top of the share screen, with the
  **Privacy** link below it.
- The link still stops working after exactly 7 days. The encrypted file is deleted up to a few
  days later (ADR 008), so the text says that the run is removed *then*, not at that moment.

| Where | English | Dutch |
|---|---|---|
| Top | Anyone with the link can see this run. You can stop sharing anytime. After 7 days the link stops working and the run is then removed from our server. | Iedereen met de link kan deze activiteit zien. Je kunt altijd stoppen met delen. Na 7 dagen werkt de link niet meer en wordt de activiteit daarna van onze server verwijderd. |
| Hide start and finish | Use this if you want to keep your start and finish hidden. It cuts a part off both ends of the route, plus a random extra. | Gebruik dit als je je start en finish verborgen wilt houden. Er gaat aan beide kanten een stuk van de route af, plus een willekeurig extra stuk. |
| Dialog, title | Show map? | Kaart tonen? |
| Dialog, text | You need the map to share a run, so you can check what others will see. | Je hebt de kaart nodig om een activiteit te delen, zodat je kunt controleren wat anderen zien. |

The dialog also shows the existing explanation about OpenStreetMap, and reuses the existing
texts for **Show map** and **Cancel**.

### Permission for the map

- **Share run** opens the dialog if the map is not allowed yet. **Show map** opens the share
  screen. **Cancel** and Android's back button return to the activity.
- The dialog does not appear if **Always show map** is on, or if the runner already allowed the
  map during this visit to the activity, with **Show map** on the page or in the dialog.
- Permission from the dialog lasts until the runner leaves the activity. The activity page then
  shows its map too. **Always show map** does not change.

### Map

- The map shows the whole route. The parts that are not shared are dashed and follow the chosen
  distance. The start and finish marks are at the ends of the shared part.
- While the map loads, or if it fails, the route is shown as a line. After a failure there is
  also a message with **Try again**. **Create link** works in all these cases.
- If nothing is left after hiding, the current message is shown instead of a map.

### Architecture, dependencies and costs

- No new packages, costs or architecture decisions. The map is the one of the activity page.

## Exclusions

- The shared web page, the server, the uploaded data and existing links.
- The privacy page and the way the start and finish are hidden.

## Mockups

[Mockups of the dialog and the share screen](designs/share-screen.html), with a made-up run and map.

## Acceptance criteria

1. The share screen starts with the new text and the Privacy link. They are no longer at the
   bottom.
2. The explanation of hiding uses the new text. No text in the app mentions where the runner lives.
3. Without permission, **Share run** shows the dialog, and nothing is requested from OpenStreetMap
   before **Show map** is pressed.
4. **Cancel** and the back button close the dialog and leave the activity open, without a map.
5. The dialog is skipped in the cases above, and does not turn on **Always show map**.
6. After leaving and reopening the activity, permission from the dialog no longer applies.
7. The map shows hidden parts dashed and changes when the distance or the switch changes.
8. When the map is loading or has failed, the line is visible and a link can be created.
9. What is uploaded for a run does not change.
10. The screens match the mockups, and all text is in both translation files.

## Open questions

None.
