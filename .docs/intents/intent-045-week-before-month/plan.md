# Plan: Week and month as a small switch in the chart

## Affected parts

| Part | Change |
|---|---|
| `src/app/src/core/statistics.ts`, `data/sqlRunStore.ts` | Week is first and the default. A stored choice keeps its number, so no change of the database |
| `src/app/src/ui/UnitSwitch.tsx` | The new switch |
| `src/app/src/ui/TotalsChart.tsx`, `StatisticsDetail.tsx` | The switch is in the card of the chart, and the row at the top is gone |
| `src/store-images/` | The image of the statistics gets the switch |
| `src/store/`, `.docs/designs/android-app-v1.md` | Release notes of 1.4.2 and the description of the page |

## Steps

1. Change the order and the default, and move the choice to the chart.
2. Test the default, the order, a kept choice, the chosen point, a period without activities, and the screen reader.
3. Store image, release notes and documentation.

## Risks

- **A screen reader could no longer reach the switch.** The chart is one image for it, so the switch and the title are outside that image.
- **A month and a week have different numbers.** A chosen point is forgotten when the unit changes.
- **Another change of 1.4.2 also rewrites the release notes** ([dev-marc/draf#43](https://github.com/dev-marc/draf/pull/43)). The second one to
  merge has to combine them.

## Check

`reviewer`: a small change of an existing choice, without new data. The setting on the phone keeps its name and numbers.
