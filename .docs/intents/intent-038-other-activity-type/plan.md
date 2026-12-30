# Plan: Another type of activity, "Other"

## Affected parts

| Part | Change |
|---|---|
| `src/app/src/core/activityType.ts`, `activityIcons.ts` | The type `other` with the rules of cycling, the word "Activity", and the icon of the mockups |
| `src/app/src/data/sqlRunStore.ts` | Number 8 for the last chosen type. No new schema version: `runs.type` is text |
| `src/app/src/locales/` | "Other" and "Overig" |
| `src/store/`, `src/store-images/`, `src/site/`, `README.md`, `.docs/designs/` | Eight types, and the release notes |

## Steps

1. Type, icon and texts, with tests.
2. Store, website and documentation.
3. Draw the store images and the website, and compare the choice of type with the mockup.

## Risks

- **The word "Activity" and the value `other`** can never change after the release.
- **Older versions** read the type as road running. That is existing behaviour, covered by a test with an unknown type.
- **Other branches for 1.4.1** change statistics, the shared image and the store texts. Whichever is merged second is adapted to the other.

## Check

`reviewer` and `tester`: this is a new feature, and it adds a value to stored activities and to the limits of GPS recording.

## Result

- `reviewer` and `tester` approve, without a fix attempt. Their remarks on a comment, a test title and a README are followed.
- [#35](https://github.com/dev-marc/draf/pull/35) was merged first. Its statistics needed no change for this type, only a test. The release notes became too long together, so
  the sentence about hiding and deleting labels and gear is gone. The `reviewer` approved the merge too.
- [#36](https://github.com/dev-marc/draf/pull/36), the styles of the image, was merged next. Both conflicts were only lines next to each other. The release notes are shortened again.
- Passed: 622 unit and 414 interface tests of the app, 95 of the test dashboard and 100 of the scripts. The 12 store images are drawn.
- Not tested on a phone. The steps are in the pull request.
- Pull request: [dev-marc/draf#37](https://github.com/dev-marc/draf/pull/37).
