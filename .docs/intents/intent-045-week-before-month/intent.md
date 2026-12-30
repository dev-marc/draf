# Intent: Week and month as a small switch in the chart, in version 1.4.2

- **ID:** intent-045
- **Status:** approved
- **Date:** 2026-12-30
- **Approved by:** @dev-marc
- **Approval date:** 2026-12-30
- **Relevant ADRs:** [ADR 016](../../adr/adr-016-one-branch-per-version.md). No new ADR
- **Mockups:** [the detail page](designs/app.html)

## Problem

On the detail pages of the statistics, Month is the first button and the default. The owner wants Week first. The
buttons also take a whole row at the top, which the owner finds too much space. This comes from [intent-037](../intent-037-label-statistics/intent.md).

## Desired outcome

A small switch "Week | Month" ("Week | Maand") stands at the top right in the card of the chart. The row at the top is gone. A runner who
never chose sees weeks.

## Affected users and systems

- Everyone who opens the page of a type, a piece of gear or a label.
- The app, its tests, the image of the statistics for Google Play, the release notes and the app design.
- Stored activities, the API and the cloud backup do not change.

## Decisions

- The switch is on the same line as the title of the chart, at the right. It still applies to both the chart and the list below it.
- It is discreet: a thin border, small text, and the chosen one in green text on a grey area instead of a bright green area.
- It looks 28 high, but can be tapped over a height of 48. A name that does not fit beside it takes two lines.
- A tap on the switch does not choose a point in the chart, and a screen reader can reach it apart from the chart.
- Without activities in the chosen period there is no chart, so no switch either. The choice is kept.
- Week is at the left and Month at the right, on all detail pages. A screen reader reads them in that order.
- Week is the default for runners who never tapped one of the two buttons. After the update they see weeks instead of months.
- A choice that was made before stays, also Month.
- The image for Google Play gets the new switch. It still shows months, so Month at the right is the chosen button there.
- No new dependencies, costs or change of the database.

## Out of scope

- The filters, the lines and figures of the chart, and the list.

## Acceptance criteria

1. On the pages of a type, a piece of gear and a label, the switch is in the card of the chart and the row at the top is gone. Week is at the left and Month at the right, in English and Dutch.
2. Without an earlier choice, Week is chosen, and the chart and the list show weeks.
3. A runner who chose Month before the update still sees months. A runner who chose Week still sees weeks.
4. A new choice still survives a restart and applies to every detail page.
5. The image for Google Play shows the same switch, with Month chosen.
6. Everything in the card fits on a phone of 320 wide. The switch can be tapped over a height of 48 and works with a screen reader.
7. In a period without activities there is no switch, and the choice is the same when activities are shown again.
8. The release notes of 1.4.2 mention the change in English and Dutch.

## Open questions

None.
