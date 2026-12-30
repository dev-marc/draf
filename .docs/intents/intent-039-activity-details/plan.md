# Plan: Clearer details on the activity page

## Affected parts

| Part | Change |
|---|---|
| `src/app/src/ui/Tile.tsx` | New: a tile with a heading, and an icon if there is one |
| `src/app/src/ui/ActivityScreen.tsx` | The tiles, with gear and labels below the map |
| `src/app/src/ui/format.ts`, `icons.ts`, `LabelTags.tsx` | A short date, a calendar and a clock, and a prop with a wider name |
| `src/app/src/locales/` | "Date" and "Start". The other headings use existing texts |
| `src/store-images/`, `.docs/designs/android-app-v1.md` | The same layout, and its description |

## Steps

1. Tiles and texts, with tests of the order on the page.
2. The image for Google Play and the documentation.

## Risks

- **Tiles that move while the page opens.** Whether there is a map is known only after the analysis. Gear and labels are not drawn before that.
- **Small phones and large text.** Date and start time go below each other when they do not fit.
- **Release notes** are at their limit of 500 characters and already name labels and gear, so they stay as they are.

## Check

`reviewer` only: a small change of layout, without new data and away from recording, storage and privacy.

## Result

- `reviewer` approves, without a fix attempt.
- Passed: 624 unit and 433 interface tests of the app, and 100 of the scripts. The 12 store images are drawn.
- In the store image, gear and labels are below the edge of the phone, and so is the map.
- The owner found an empty space below the date and start time on a phone. The tiles could grow inside a row that wraps, so React Native kept
  the height of two lines. Repeated and repaired with Yoga, on widths of 320 to 430 and text sizes of 0.85 to 2.
- The owner then asked for the same small space between all blocks. The intent, mockups and store image have it too.
- Neither is tested on a phone. The steps are in the pull request.
- Pull request: [dev-marc/draf#39](https://github.com/dev-marc/draf/pull/39).
