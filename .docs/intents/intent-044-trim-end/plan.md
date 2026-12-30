# Plan: Trim the end of an activity

Builds [intent-044](intent.md) on branch `claude/laughing-lovelace-t9y3c3`, from and to `v1.4.2/main`. The session that builds it may only push to
that branch name.

## Affected parts

| Part | Change |
|---|---|
| `src/app/src/core/trimEnd.ts` | New: places on the slider, what stays, the new figures, and trimming |
| `src/app/src/data/sqlRunStore.ts`, `core/ports.ts` | New: `trimRun`, in one transaction. The schema does not change |
| `src/app/src/core/analysis/route.ts` | A part of a route can be drawn in the frame of the whole route |
| `src/app/src/ui/TrimScreen.tsx`, `EndSlider.tsx` | New: the page and the slider |
| `src/app/src/ui/SharePage.tsx` | Now `ActionPage.tsx`: the image view and this page have the same top |
| `RouteMap.tsx`, `RouteFrame.tsx`, `RouteLine.tsx` | Draw the part that will be deleted |
| `ActivityBar.tsx`, `ActivityScreen.tsx` | The item in the menu, and opening the page |
| Texts, release notes, app design, ADR 003 | Updated |

The store images do not change: they show neither the menu nor the new page.

## Choices

- The slider counts recorded time, as Total time does. A pause is one place on it, so an end "during a pause" is the end of the segment before it.
- "The map is off" uses the existing part of the activity page, without its link to the settings. The button is therefore below the text instead of
  beside it as in the mockup.

## Risks

- **Deleting too much or too little:** one transaction, a confirmation, and tests at a pause, in each segment and with two clocks that differ.
- **Other figures afterwards than before confirming:** the figures on the screen are those that are stored.
- **A slow slider on a long run:** the route is drawn later than the slider, and the full analysis only runs when the finger is gone.

## Check

`reviewer` and `tester`, separately: this is a new feature that deletes stored data. There are no screenshots of the built screens: this environment has
no Android device or emulator. The owner checks the look and feel on a phone.

## Result

Checked at commit `02b337a` on 2026-12-30. After that, only documentation changed.

| Command | Passed | Failed | Skipped |
|---|---|---|---|
| `src/app`: type check | ok | 0 | - |
| `src/app`: `npm run test:unit` | 677 | 0 | 0 |
| `src/app`: `npm run test:ui -- --no-cache` | 486 | 0 | 0 |
| `src/web`: type check | ok | 0 | - |
| `src/web`: `npm test` | 95 | 0 | 0 |
| `node --test scripts/*.test.mjs` | 100 | 0 | 0 |

- `reviewer`: approved the first version and the fix.
- `tester`: rejected the first version, because the confirmation did not fit with large text, the cut was wrong with a phone clock behind GPS and no GPS
  at the end, and two breaks were not noticed by a test. Approved after one fix.
- Not tested: a real phone. See the pull request for the steps.
- After merging `v1.4.2/main` with pull request 43, which removed tests of a style, all checks passed again: 670 unit, 481 interface, 95 and 100. Only the
  release notes had a conflict; both texts are kept, and the one on trimming is shorter.
- Pull request: [46](https://github.com/dev-marc/draf/pull/46)
