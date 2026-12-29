# Plan: a share menu with a view for the image and for the link

Intent: [intent.md](intent.md)

## Affected parts

| Part | Change |
|---|---|
| `src/app/src/ui/ActivityBar.tsx`, `ActivityScreen.tsx` | The share menu, and the view that it opens |
| `src/app/src/ui/SharePage.tsx` | New: title and share button that stay at the top |
| `src/app/src/ui/ImageScreen.tsx` | Makes the image again after each change, with the choices below it |
| `src/app/src/ui/LinkScreen.tsx` | Replaces `ShareScreen.tsx` |
| `src/app/src/ui/useShareOptions.ts`, `SharePanel.tsx` | The choices, for both views, always visible |
| `src/app/src/ui/ShareCard.tsx`, `ShareLink.tsx` | The card on the link view, without a second share button |
| `src/app/src/platform/shareImage.ts` | The picture of the map is kept between the shared files |
| Texts, app design, release notes | The new flow |

## Risks

- **An old choice is shared.** Each image belongs to one set of choices. The button compares them, so it is off in the same moment as the
  change, and an image that arrives late is thrown away.
- **Many requests to OpenStreetMap.** The app waits 0.4 seconds after the last change, and keeps the picture of the map.
- **The image is never ready on a real phone.** There are two traps that the tests cannot show: Android may not draw what is
  scrolled out of sight, and `react-native-svg` does not report a picture that is in memory. The drawing is outside the part that scrolls, and each one uses
  another address for the map.
- **A map fails without need.** MapLibre does not say which map a failed tile belongs to. After a change while the first map is still loading, a
  failed tile of that one also stops the new one. The runner then sees "Try again"; an incomplete map is never shared.
- **Files stay behind.** Images that were not shared and the map are deleted when they are replaced or the runner leaves. If Android closes the
  app first, the clean-up of shared files after an hour removes them.

## Choices during the build

- The link view does not open the share menu if the runner has left Draf during the upload either.
- If the route is too short to hide its ends, the image view says so below the image.

## Check

`reviewer` and `tester`: sharing decides what others see.

## Result

- 532 unit tests and 341 screen tests pass. The views were compared with the mockups in a browser at 360 px wide, in both languages.
- `reviewer` approved, and `tester` after one fix: the map was deleted after an hour in the view, and tests were missing for the wait before a new
  map, trying again after a failure and the distance.
- Not tried on a real phone. The steps are in the pull request.
