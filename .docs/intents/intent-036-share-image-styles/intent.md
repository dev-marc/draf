# Intent: Styles for the shared image, in version 1.4.1

- **ID:** intent-036
- **Status:** approved
- **Date:** 2026-12-29
- **Approved by:** @dev-marc
- **Approval date:** 2026-12-29
- **Relevant ADRs:** [ADR 012](../../adr/adr-012-runner-chooses-what-is-shared.md),
  [ADR 013](../../adr/adr-013-type-of-activity-is-always-shared.md), [ADR 014](../../adr/adr-014-description-is-shared-by-choice.md) and
  [ADR 016](../../adr/adr-016-one-branch-per-version.md). Also ADR 018 (labels) and ADR 019 (gear), which come with intent-034 and
  intent-035. No new ADR
- **Mockups:** [the four styles and the image view](designs/app.html)

## Problem

Every shared image looks the same. The name is in plain white letters that do not look like Draf, and the description is small.

## Desired outcome

Runners choose one of four styles for their image. The name stands out in the letters of Draf, and the description is easier to read.

## Affected users and systems

- Everyone who shares an image.
- The image, the image view, the choices that the app remembers, the store image of the image view, release notes and documentation.
- What can be shared, the stored activities, the API and the cloud backup do not change.

## Decisions

### All styles

- The name is small, slanted, in capitals and in the green of Draf, after the icon of the type. A name that does not fit ends with dots.
- The order is: name, date and time, gear and labels, description. The date and time are always below the name, no longer at the right.
- Gear and labels share one line of their own in the header: first the gear, then the labels. What does not fit goes to a second row. If
  two rows are not enough, the names are cut, with dots at the end. In Race number, this line is in the black part at the top.
- The description has letters of 38 pixels instead of 32, on at most four lines.
- Each part follows its own switch. What is off is not in the image and leaves no gap. The icon of the type is always there.
- "Hide start and finish" applies to every style, also to the lines of Echo.
- When the route is too short to hide its ends, the image keeps its style, without a route. Echo then has no lines either.
- The image stays 1080 × 1350 pixels, with the slogan and `draf.run` at the bottom.

### The four styles

| Style | In Dutch | Look | Map |
|---|---|---|---|
| Map | Kaart | The current layout. This is the default | Can be on or off |
| Poster | Poster | The distance very large, with the route over it | Never |
| Race number | Startnummer | The distance as the number, with the route small at the right | Can be on or off |
| Echo | Echo | Lines that spread out from the route, like contours | Never |

- With the map off, Map and Race number show only the shape of the route.
- In Poster and Race number, the large figure is there only once, so not again between the small figures. When the distance is off, the first
  figure that is on takes its place, in this order: moving time, elevation gain, total time. It becomes smaller when it is long, such as 1:46:18.
- When there is much to show, the route and the large figure become smaller. Texts do not.

### Choosing

- The image view gets a dropdown "Style" ("Stijl") directly below the image and above the switches.
- After a choice, the image is made again by itself, as after a change of a switch. Until it is ready, sharing is off.
- Draf remembers the last style for the next activity. An unknown or missing style becomes Map.
- Poster and Echo have no switch for the map, and make no contact with OpenStreetMap. The choice for the map comes back with Map and Race number.

### In general

- The dropdown is made in the app itself, in the style of the existing menu. No new dependencies and no costs.
- All texts are in English and Dutch.
- This is built after labels (intent-034) and gear (intent-035) are in `v1.4.1/main`, because all three change the same image. These mockups
  replace the mockups of the image in those two intents.

## Out of scope

- Other sizes, and colours or styles that runners make themselves.
- A preview of all styles next to each other.
- New switches for what is shared.

## Acceptance criteria

1. After an update, the image has the style Map, with the choices that the runner made before.
2. The dropdown shows the four styles and which one is chosen. The chosen style is still there for another activity and after a restart.
3. The four styles look like the mockups, with the switches as they are at first and with everything on.
4. In every style, each part that is off is not in the image. Tests show this for each switch, also for the large figure.
5. With the distance off, Poster and Race number show the next figure large, and only once.
6. Poster and Echo make no request to OpenStreetMap, also when the map is on for the other styles.
7. With "Hide start and finish" on, no style contains a hidden part of the route.
8. A name of 60 characters, gear of 30, three labels of 20, a description of 500 and a marathon with a total time over 4 hours fit in every style,
   without overlap, in both languages.
9. An activity without a route, or with one that is too short, gives an image in every style.
10. After quick changes of style, only the image of the last choice can be shared.
11. A screen reader says which style is chosen, and can open the dropdown, choose and close it.
12. The store image of the image view shows the dropdown and the new layout.

The real map, the speed of making Echo and sharing to other apps can only be checked by the owner on a phone.

## Open questions

None.
