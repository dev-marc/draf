# Plan: Styles for the shared image

## Affected parts

| Part | Change |
|---|---|
| `src/app/src/core/imageStyle.ts` | The four styles, the default, and which ones can have a map |
| `src/app/src/core/imageLayout.ts` | Where everything goes for each style, the line with gear and labels, the large figure. Taken out of `shareImage.ts` |
| `src/app/src/core/shareImage.ts` | Better estimated widths of texts, the width of Anton, free space around the route, fewer points for the rings |
| `src/app/src/data/sqlRunStore.ts` | The setting `image_style`. No new schema version |
| `src/app/src/ui/` | `ShareImage` and `ImageRoute` draw the styles, `StylePicker` is the dropdown, `ImageScreen` and `SharePanel` follow the style |
| `src/store/`, `src/store-images/` | Release notes, the store image of the image view |
| `.docs/designs/android-app-v1.md` | How the image is made |

## Steps

1. Rules and storage, with tests.
2. Drawing and the dropdown, with tests.
3. Compare the drawn styles with the mockups, also with long texts and with little to show.
4. Store image, release notes and documentation.

## Risks

- **Hidden parts of the route:** the rings of Echo use only the visible part, as the line does. A test checks every style.
- **A map that nobody asked for:** Poster and Echo turn the map off in the choices for the image, so that no request is made. The choice of the runner stays.
- **Text that runs over something else:** the layout is checked for every combination of switches, with and without a route.
- **Speed of Echo:** the route is drawn 23 times. The rings therefore have at most one point per 8 pixels. The real speed needs a phone.

## Choices during the build

- When the space for the number, route and figures of Race number runs out, the number becomes smaller first.
- With more than two small figures, Race number shows them in two columns, as in the mockup with everything on.
- The estimated widths of letters were too wide, so lines ended too early. They now come from the font files.
- The list opens above the row when there is no room below it.

## Verification

Unit, storage and interface tests, the tests of the test dashboard and scripts, the store images, and the image drawn in a browser next to the mockups. Not on
a phone: see the pull request.

## Check

`reviewer` and `tester`: this is a new feature that changes how what is shared is shown, and it must not show hidden parts of a route.

## Result

Built as in the intent and the mockups. `reviewer` and `tester` approved the first version. One round of fixes followed: the widths of the letters (lines ended
earlier than in the mockups), then Korean and Japanese text that was cut much too early, the line break in the store image, and tests for behaviour that no
test noticed.

Pull request: https://github.com/dev-marc/draf/pull/36
