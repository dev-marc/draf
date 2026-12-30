# Plan: Statistics by type, gear and label

## Affected parts

| Part | Change |
|---|---|
| `src/core/statistics.ts` | Replaces `months.ts`: months and ISO weeks, the filter on time, totals, groups, points and scales of the chart, one unit for a page |
| `src/data/sqlRunStore.ts` | Keeps the choice between month and week as `statistics_unit` in `settings`. No new schema version |
| `src/ui/StatisticsDetail.tsx` | The page of a type, a piece of gear and a label. Replaces `StatisticsScreen.tsx` |
| `src/ui/` | Lists of types and labels, rows with a total, dropdown, figures side by side, chart, menu, page with gear, pages in `App.tsx` |
| `src/store/`, `src/store-images/`, `.docs/designs/` | Release notes, description, the image of the statistics, app design |

## Steps

1. Rules and storage, with tests.
2. Screens and texts, with tests.
3. Documentation, store page and store image.
4. Compare the built screens with the mockups.

## Risks

- **Going back:** an activity, the settings and a list are all one step away from the page. The view of the page is kept in `App.tsx`, and tests go every way.
- **Something that is gone:** the last activity, a label or gear can be deleted behind the page. The page then goes to its list.
- **Many weeks:** the months or weeks and activities are in a list that only draws what is visible.
- **Small phones and large text:** the figures become smaller together. Checked at 320 wide.

## Choices during the build

- **The filter "All" starts the chart** at the first activity that matches the filter on type.
- **A tap on the chosen point** of the chart hides its figures again.
- **Open months close** when the runner changes between month and week.
- **The figures are green for the distance**, as in the list of activities. The owner asked for this after the first build.
- **The width of figures** in the font Anton is estimated, as for the shared image.

## Verification

Unit, storage and interface tests, the scripts, the store images, and the real screens in a browser through `react-native-web`, at 320 and 360 wide.
Not on a phone: see the pull request.

## Check

`reviewer` and `tester`: this is a new feature.

## Result

- `reviewer` approves. `tester` approves after one fix attempt: parts of five acceptance criteria could break without a failing test, and a filter on
  type came back by itself after the type had been gone. Both are fixed.
- Passed: 588 unit and 383 interface tests of the app, 95 of the test dashboard and 100 of the scripts. The 12 store images are drawn.
- Not tested on a phone. The steps are in the pull request.
- Pull request: [dev-marc/draf#35](https://github.com/dev-marc/draf/pull/35).
