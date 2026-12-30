# Plan: Password manager

## Affected parts

| Part | Change |
|---|---|
| `src/app/modules/autofill/` | New: a native module of one file, with `commit` and `cancel` of Android's `AutofillManager` |
| `src/app/src/platform/autofill.ts` | Calls it. Without the module, or when it fails, everything goes on |
| `src/app/src/core/backup.ts` | Compares the whole password; the names under which passwords are saved |
| `src/app/src/ui/` | `PasswordFields` replaces `PasswordInput`: name and password. Check, restore and the new line |
| `src/app/src/locales/`, `src/store/` | Texts and release notes, in English and Dutch |
| `.github/workflows/build-android-app.yml` | The key of the Gradle cache also covers `modules/` |

## Steps

1. Native module, rules, screens and texts, with tests.
2. Documentation, release notes and lessons.
3. Compare the built screens with the mockups.

## Risks

- **The password manager decides.** Tests cannot show that it offers to save. The owner checks that on a phone with the test app.
- **A wrong password is saved.** Android takes fields that disappear for a form that is done. Draf therefore says that it is done, or
  cancelled, while the fields are still on the screen.
- **The name is not saved.** Android leaves fields that are not editable out of Autofill. The fixed name is therefore editable, and undoes
  every change.

## Choices during the build

- **After a failure the form stays open instead of being cancelled.** The runner can then try again, and the password manager still offers
  to save after that. Nothing is offered as long as it fails. Leaving the page cancels.
- **Restoring a cloud backup** keeps the page with the password until the backup is opened, with "Restoring…" on the button. Only then is it
  known that the password is right.
- **The fields use the kind "password", not "new password".** For a new one, a password manager may suggest a password of its own.
- **While Draf uses a password, the fields undo every change.** A password manager saves what is in the fields when it hears that the form is
  done, so another text could be saved as the password.
- **No Back button:** the mockups have one, but the pages of Draf have none and use the back button or gesture of Android.
- **The store images** do not show these screens and stay the same.

## Verification

Unit and interface tests, type check, tests of the scripts, and the screens drawn in a browser next to the mockups.

## Check

`reviewer` and `tester`: this is a new feature that handles passwords.

## Result

- The first version was rejected by `reviewer` and `tester`: another text could be saved as the password while Draf was busy, the password did
  not fit at 320 wide, and some paths had no tests. Both approve
  after one fix attempt.
- `v1.4.1/main` was merged in twice after that. Only the release notes conflicted; all tests ran again.
- Not tested on a phone. The steps are in the pull request.
- Pull request: [dev-marc/draf#38](https://github.com/dev-marc/draf/pull/38).
