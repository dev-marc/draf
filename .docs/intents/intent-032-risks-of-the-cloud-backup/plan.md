# Plan: Accept the risks before the cloud backup starts

Intent: [intent.md](intent.md)

## Affected parts

| Part | Change |
|---|---|
| `src/app/src/ui/CloudScreen.tsx` | A step with the risks before setting up and restoring |
| `src/app/src/ui/Checkbox.tsx`, `Icon.tsx` | New: a box to tick, and its check mark |
| `src/app/src/locales/` | The risks, the text of the box and the new title |
| `src/app/tests/ui/cloud.test.tsx` | Tests for the step, and the tests that go through it |
| `.docs/designs/android-app-v1.md`, `src/store/*/release-notes.txt` | Documentation and release notes |

## Risks

- **A way around the step:** both buttons go through one function, which asks when the backup is off or was turned off elsewhere.
  If another phone turns the backup off while a new password is made or the password is asked again, the page says so and
  the risks come first.
- **Someone with a working backup gets stuck:** a new password, and entering the password again, skip the step. Existing tests go through both.

## Choices during the build

- The button is the existing one: in Dutch it says "Verder" where the mockup has "Doorgaan", and when it is off it is dimmed green instead of grey.
  The link to Privacy has its usual size, which is larger than in the mockup.

## Check

`reviewer` and `tester`: this is about privacy, and it is in the way of a function that people may need to get their activities back.

## Result

- **First check:** the reviewer approved, the tester rejected. Both found that the backup could be turned on again without the
  risks, when another phone turned it off while a page was open. This is now asked again at the end, with two tests.
- **Tests:** typecheck, 532 unit tests, 345 screen tests and 90 script tests pass.
- **Not checked:** a real phone, with TalkBack, large text and the navigation bar with three buttons.
