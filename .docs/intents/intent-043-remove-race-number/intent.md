# Intent: Remove the style Race number, in version 1.4.2

- **ID:** intent-043
- **Status:** approved
- **Date:** 2026-12-30
- **Approved by:** @dev-marc
- **Approval date:** 2026-12-30
- **Relevant ADRs:** [ADR 012](../../adr/adr-012-runner-chooses-what-is-shared.md) and
  [ADR 016](../../adr/adr-016-one-branch-per-version.md). No new ADR
- **Mockups:** [the list of styles](designs/app.html)

## Problem

The owner no longer wants the style Race number ("Startnummer") for the shared image. It came with
[intent-036](../intent-036-share-image-styles/intent.md).

## Desired outcome

Runners choose from Map, Poster and Echo, and from Photo if the activity has images.

## Affected users and systems

- Everyone who shares an image, mainly runners who last chose Race number.
- The list of styles, the code that draws the image, tests, release notes and the app design.
- The other styles, stored activities, the API and the cloud backup do not change.

## Decisions

- Race number is removed completely, with its texts, layout, colours and drawing code.
- A runner who last chose Race number gets Map, without a message. Their other choices stay, also the one for the map.
- The number under which the app stored Race number is not used again for another style.
- "Hide start and finish" does not change: it stays visible and works in every style, also without a map.
- No new dependencies, costs or change of the database.

## Out of scope

- Hiding "Hide start and finish" when there is no map. The owner dropped this on 2026-12-30.
- Changes to the look of the other styles.

## Acceptance criteria

1. The list shows Map, Poster and Echo, and also Photo for an activity with images, in English and Dutch.
2. After an update, a runner who had chosen Race number sees Map, with the same switches as before.
3. Another chosen style is still chosen after the update.
4. The images in the other styles are the same as in 1.4.1.
5. "Hide start and finish" is there in every style and works as in 1.4.1.
6. No code or text of Race number is left in the app, except the note that its stored number is taken.
7. The release notes of 1.4.2 say in English and Dutch that the style is gone.

## Open questions

None.
