# Intent: Save and fill in passwords with a password manager, in version 1.4.1

- **ID:** intent-038
- **Status:** draft
- **Date:** 2026-12-30
- **Approved by:** not yet
- **Approval date:** not yet
- **Relevant ADRs:** [ADR 009](../../adr/adr-009-optional-backup-password.md),
  [ADR 010](../../adr/adr-010-cloud-backup-with-one-password.md) and
  [ADR 016](../../adr/adr-016-one-branch-per-version.md). No new ADR.
- **Mockups:** [password, check and restore](designs/app.html)

## Problem

Draf creates the backup password and the export password, shows each only once and asks the runner to keep it in a password
manager. The password manager cannot help: the password is only text on the screen, and the input fields turn autofill off.
Runners have to create the entry, and find it again, by hand.

## Desired outcome

After a new password is shown and checked, the password manager can offer to save it. When restoring, it can fill it in.

## Affected users and systems

- Runners who protect an export or use the encrypted cloud backup.
- The password, check and restore screens, their texts, the release notes and documentation.
- The passwords, encryption, files, API and stored data do not change.

## Decisions

### Technique

- Draf uses Android Autofill, for both passwords and both directions. There are no new dependencies and no costs.
- React Native cannot tell Android that a form is done, so Draf gets a few lines of its own native Android code for that.
- The password manager decides whether it offers to save or fill in. Draf cannot see whether it did.

### Saving

- The page with the password keeps the copy button, the warning that it is shown only once and the button "I have saved it".
  One line is added: the password manager may offer to save it after the next step. The offer is an extra; runners still save the
  password themselves first.
- The check asks for the whole password instead of the last 5 characters. Otherwise a password manager could save those 5
  characters as the password.
- Lower case, spaces and missing hyphens are still corrected. A wrong password gives a message, and the runner can try again.
- Draf tells Android that the form is done only when the check is right and the backup is on, or the export password is stored on
  the phone. Leaving the page or a failure cancels the form, so that no unused password is offered.

### Names

- A fixed name is above the password field in the check, and is saved as the username: `Draf backup` or
  `Draf export 2026-12-30`, with the local date on which the password was made. It is the same in English and Dutch.
- A new backup password can replace the old one, because Draf deletes the old backup. Each export password keeps its own entry,
  because older exports still need it.

### Filling in

- The pages to restore a cloud backup and to open an export get a name field above the password. It is empty and optional, for the
  password manager to fill in. Draf does not use what is in it.
- After filling in, the runner still taps the button. Nothing starts by itself.

### In general

- The keyboard still must not learn the password, and Draf never logs it.
- Without a password manager everything works as before, except that the check needs the whole password.
- All texts are in English and Dutch.

## Out of scope

- Android's Credential Manager and passkeys.
- Offering passwords made before this version. The password manager may offer to save one when it is typed to restore.
- Choosing your own password.

## Acceptance criteria

1. The check accepts the whole password, also in lower case, with spaces or without hyphens. The last 5 characters alone, or a wrong
   password, give a message and nothing is turned on, stored or exported.
2. The check shows `Draf backup` for the backup password, and `Draf export` with the local date for the export password.
3. The name and password fields on the check and restore pages are marked for Autofill as username and password. Other fields in
   Draf stay excluded.
4. Android is told that the form is done once, only after success. A failure, going back or a wrong password does not do so.
5. Restoring works with the name empty, filled in or changed. Filling in does not start a restore.
6. The password page has the new line and still has the copy button, the warning and "I have saved it".
7. The fields ask the keyboard not to learn or correct what is typed.
8. The screens look like the mockups in both languages, also on a phone of 320 wide.
9. On the owner's phone, with their password manager: after setting up a cloud backup and after a new export password it offers to save
   the whole password under the right name, and it can fill in both when restoring.

Criterion 9 can only be checked by the owner on a phone. If the password manager offers nothing there, the approach is discussed again.

## Open questions

1. Two export passwords made on the same day get the same name, so the password manager may offer to replace the first, which is
   still needed for that day's earlier exports. Proposal: add the time, as in `Draf export 2026-12-30 14:05`.
