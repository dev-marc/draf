# Plan: Delete an activity

- **Intent:** [intent-015](intent.md)
- **Date:** 2026-12-25
- **Pull request:** [dev-marc/draf#13](https://github.com/dev-marc/draf/pull/13)
- **Check:** reviewer and tester. It is a new feature that deletes stored runs.

## Affected parts

| Part | Change |
|---|---|
| `src/app/src/core/ports.ts`, `src/app/src/data/sqlRunStore.ts` | Delete a finished run, and tell whether it was in a confirmed backup. No schema change |
| `src/app/src/ui/DeleteActivity.tsx`, `ActivityScreen.tsx` | Button, confirmation, toast and message |
| `src/app/src/locales/` | English and Dutch texts |
| `src/app/tests/` | New tests for the storage and the screens |
| App design and README | Describe deleting |

## Steps

1. Delete a run in one transaction, with tests for the storage and for backups.
2. Build the button and the dialog, with tests that run the whole app.
3. Update the documentation.
4. Run all checks and have both agents check the work.

## Risks

- **A run that is only partly deleted.** One transaction covers all three tables. Tests let
  each table fail.
- **Deleting the wrong run.** Only a finished run can be deleted, by its ID. Tests compare the
  other runs before and after.
- **Look and toast on a phone.** Automated tests simulate Android. The owner checks these on
  a phone.

## Verification

In `src/app`: `npm run typecheck`, `npm run test:unit` and `npm run test:ui`. The web app does
not use the changed files.

## Test result (2026-12-25)

The type check, 254 logic and storage tests and 126 interface tests pass. The reviewer and the
tester both approved the first version, without fix rounds. The tester broke the code on purpose
in 21 ways; the new tests noticed 17. The other four are the scroll to the failure message, a
failure while opening the dialog, the button order and the style of the confirm button. The
tester confirmed the second with a separate test and the last two by reading the code.

Not tested: the screens, the toast and the scroll on a phone.
