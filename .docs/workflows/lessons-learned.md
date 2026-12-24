# Lessons learned

Read this before each change. Add a lesson only if it would prevent a repeated mistake
and is not already clear from the code or documentation. Keep each one short, and
remove lessons that no longer apply. The owner approves changes in the pull request.

## Testing and review

- **Question the rules too.** Code and tests based on the same wrong assumption pass
  together. Work through examples of what the runner should see, including wrong or
  late input.
- **Prove that a check can fail.** For an important check, break the code on a scratch
  copy once and confirm that a test notices.
- **Run Jest with `--no-cache` when reviewing.** A warm cache once hid a timeout.

## Android app

- **Never compare GPS times with the phone clock.** A phone clock running one hour
  ahead once made the app lose every GPS fix. See the
  [app design](../designs/android-app-v1.md).
- **Set the time and time zone in UI tests after importing React Native Testing
  Library.** The import resets Jest's fake clock. Advance time in steps of one second.
- **List Expo config plugins written in TypeScript as `./plugins/x.ts`.** Importing
  them in `app.config.ts` fails.

## Windows

- **In PowerShell 5.1, use `[IO.File]::ReadAllText` for files that may be empty.**
  `Get-Content -Raw` returns null for them.
