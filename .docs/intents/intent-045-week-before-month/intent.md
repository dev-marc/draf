# Intent: Week before month in the statistics, in version 1.4.2

- **ID:** intent-045
- **Status:** draft
- **Date:** 2026-12-30
- **Approved by:** -
- **Approval date:** -
- **Relevant ADRs:** [ADR 016](../../adr/adr-016-one-branch-per-version.md). No new ADR
- **Mockups:** [the detail page](designs/app.html)

## Problem

On the detail pages of the statistics, Month is the first button and the default. The owner wants Week first. The current order and
default come from [intent-037](../intent-037-label-statistics/intent.md).

## Desired outcome

The choice reads "Week | Month" ("Week | Maand"), and a runner who never chose sees weeks.

## Affected users and systems

- Everyone who opens the page of a type, a piece of gear or a label.
- The app, its tests, the image of the statistics for Google Play, the release notes and the app design.
- Stored activities, the API and the cloud backup do not change.

## Decisions

- Week is at the left and Month at the right, on all detail pages. A screen reader reads them in that order.
- Week is the default for runners who never tapped one of the two buttons. After the update they see weeks instead of months.
- A choice that was made before stays, also Month.
- The image for Google Play gets the new order. It still shows months, so Month at the right is the chosen button there.
- No new dependencies, costs or change of the database.

## Out of scope

- The filters, the chart, the figures and the look of the buttons.

## Acceptance criteria

1. On the pages of a type, a piece of gear and a label, Week is at the left and Month at the right, in English and Dutch.
2. Without an earlier choice, Week is chosen, and the chart and the list show weeks.
3. A runner who chose Month before the update still sees months. A runner who chose Week still sees weeks.
4. A new choice still survives a restart and applies to every detail page.
5. The image for Google Play shows the same order, with Month chosen.
6. The release notes of 1.4.2 mention the change in English and Dutch.

## Open questions

None.
