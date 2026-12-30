# Plan: Remove the style Race number

## Affected parts

| Part | Change |
|---|---|
| `src/app/src/core/imageStyle.ts`, `imageLayout.ts` | The style and its layout are gone, with what only that layout needed |
| `src/app/src/ui/` | `ShareImage`, `ImageRoute`, `ImageScreen` and `tokens` no longer draw the paper, the holes, the small map and small names of figures |
| `src/app/src/data/sqlRunStore.ts` | Number 3 is not a style any more, so it is read as Map. No change of the database |
| `src/app/src/locales/` | The name of the style is gone |
| `src/store/`, `.docs/designs/android-app-v1.md` | Release notes of 1.4.2 and the description of the styles |

The store image of the image view shows only the style Map, so it does not change.

## Steps

1. Remove the style, its layout and its drawing.
2. Change the tests that used it, and test that a stored 3 becomes Map.
3. Compare the layout of the other styles with 1.4.1, for every choice.
4. Release notes and documentation.

## Risks

- **The other styles share code with this one.** The comparison with 1.4.1 must show no difference.
- **Tests that used Race number also proved other things,** such as a new map for another size and the switch of the map that comes back.
  They now use Map or Echo.

## Check

`reviewer`: a small removal, without new data or behavior. Hiding the start and finish does not change.

## Result

- `reviewer` approves, without a fix attempt. Its remark that no test fixed the stored numbers of the styles is followed with a test.
- Passed: 641 unit and 467 interface tests of the app, 95 of the test dashboard and 100 of the scripts.
- The layout of the other styles is the same as in 1.4.1 in 491,520 combinations, and the drawing in 576.
- Not tested on a phone. The steps are in the pull request.
- Pull request: [dev-marc/draf#43](https://github.com/dev-marc/draf/pull/43).
