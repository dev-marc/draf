# Plan: Edit an activity in a full-screen view

## Affected parts

| Part | Change |
|---|---|
| `src/app/src/ui/EditActivity.tsx` | A full-screen view with a fixed footer, and the new order of the fields |
| `src/app/tests/ui/edit.test.tsx` | New tests of the view |
| `src/store/*/release-notes.txt`, `.docs/designs/android-app-v1.md` | The notes of 1.4.2, and the description of the view |

The store images do not show this view, so they do not change.

## Steps

1. Keep a `Modal`, but let it fill the screen. The page behind it stays as it was, and the windows for gear still open in front.
2. Put the title and fields in a part that scrolls, and the message and buttons in a footer below it.
3. Tests, documentation and release notes.

## Risks

- **Keyboard:** the footer has room for the navigation bar, which the keyboard covers. That room is subtracted, so that the footer stands
  right above the keyboard. Only a phone shows this for certain.
- **Release notes:** the other changes for 1.4.2 changed the same lines. The conflict is solved, with all the new lines kept.
- **Message in the footer:** it uses the `Notice` of the app, with a red border all around, instead of the red line in the mockup.

## Check

`reviewer`: a small change of one screen. What is stored, and how, does not change.

## Result

- `reviewer` approves, without a fix attempt.
- Passed: 648 unit and 477 interface tests of the app, and 100 of the scripts.
- After merging the three other changes of 1.4.2: 670 unit and 491 interface tests of the app, 95 of the web app, and 100 of the scripts passed.
- Calculated with Yoga: the buttons stand side by side at normal text size, and below each other with large text.
- Known limit: with very large text, the message that saving failed and an open keyboard, the buttons can be behind the keyboard until it closes.
- Not tested on a phone. The steps are in the pull request.
- Pull request: [dev-marc/draf#44](https://github.com/dev-marc/draf/pull/44).
