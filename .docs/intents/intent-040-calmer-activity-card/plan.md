# Plan: A calmer activity card

## Affected parts

| Part | Change |
|---|---|
| `src/app/src/ui/ActivityList.tsx` | The order of the card, which Statistics uses too, without labels, and the style of the date |
| `src/app/src/ui/LabelTags.tsx` | Only the activity page still uses it, so the choice whether it reads itself out is gone |
| `src/app/src/locales/` | The texts for a screen reader end with the date and time |
| `src/store-images/screens.mjs`, `.docs/designs/android-app-v1.md` | The same card, and its description |

## Steps

1. The card and its texts, with tests for the order, the screen reader and the missing labels, in the list and in Statistics.
2. The store image and the documentation.
3. Draw the store images and compare the list with the mockup.

## Risks

- **Tests that look for the end of the text of a card** have to follow the new order. They keep checking the same things.
- **[#39](https://github.com/dev-marc/draf/pull/39)** changed the activity page and the number of this intent, which was 039 before.

## Check

`reviewer`: a small change of one part of the screen, without new data or behavior.

## Result

- Pending.
