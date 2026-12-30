# Intent: A calmer activity card in version 1.4.1

- **ID:** intent-039
- **Status:** draft
- **Date:** 2026-12-30
- **Approved by:** -
- **Approval date:** -
- **Relevant ADRs:** [ADR 016](../../adr/adr-016-one-branch-per-version.md). No new ADR.
- **Mockups:** [app](designs/app.html)

## Problem

In the overview of activities, the labels and the date are between the name and the figures. The figures are what the runner looks for.

## Desired outcome

The figures are directly below the name, and the card has less on it.

## Affected users and systems

- Everyone who uses Draf.
- The card of an activity, in the list and in Statistics, which use the same one.
- The store image of the list, and the documentation.

## Decisions

- **Order of the card:** the name, then distance, moving time and pace or speed, then the date and time.
- **No labels** on the card. This replaces the decision in [intent-034](../intent-034-version-1-4-1/intent.md) that labels are in the list.
- Both apply to the list and to the activities in Statistics.
- **Screen reader:** says the same as the card, in the same order after the type, and no labels.
- **Date and time:** on one line in small, grey, normal letters, such as "Sun 27 December 2026, 08:12". No longer bold or in capitals.
  This is the style of the date on the activity page.
- The icon, name and figures keep their style.
- **Release notes:** no extra line. Labels are new in 1.4.1, so runners have never seen them in the list.
- No new dependencies and no costs.

## Out of scope

- Labels on the activity page, in the edit window, in the settings, in Statistics as a group, and on the image.
- The order of activities in the list.

## Acceptance criteria

1. In the list, the date and time are below the figures, in small normal letters, as in the mockups.
2. An activity with labels shows none of them in the list. Its activity page still does.
3. Both are also true for the activities in Statistics.
4. A screen reader says the type, name, figures, date and time, and no labels, in English and Dutch. This also works for an activity
   without a moving time or pace.
5. The card fits on a phone of 320 wide, also with a long name.
6. The store image of the list looks like the app.

## Open questions

None.
