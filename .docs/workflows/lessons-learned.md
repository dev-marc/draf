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
- **Compare a page's `scrollWidth` with the width you asked for, not with `innerWidth`.** In
  mobile emulation both grow along with content that is too wide, which hid an overflow.
- **Run tests in a Linux container before a workflow depends on them.** The storage tests passed
  on Windows but hit a time limit on Linux, where syncing to disk was slower.
- **Check that a scan covered everything before trusting a clean result.** `npm sbom --omit dev`
  listed 45 of about 500 packages, without `expo` and `react-native`, and gave no warning.
- **A check against Git history must fail when that history is missing.** A workflow without all tags compared the release
  notes with nothing, and passed.
- **Run new tests several times in a row.** Tests of the upload limits passed the first time and failed
  later, because an earlier run had left its counters in the storage emulator.
- **Check what a temporary environment inherits.** Azure Static Web Apps copies the settings of a site,
  with its keys, to the environments of pull requests. Trials therefore have their own site.
- **Never run the API tests twice at the same time against one Azurite.** The clean-up in one run also deletes the
  backups of the other, because every test picks its own random date.
- **Test an action while an earlier one is still waiting.** A deletion that waited for the server was undone by a
  restore. Both worked on their own.
- **Let a test double record what it is given.** One for map layers drew nothing, so tests passed when hidden
  parts of a route were drawn as shared.
- **Take texts from the translation files in checks that something is not shown.** After a change of wording, a
  check for the absence of the old text passes for the wrong reason.
- **Expect a workflow that skips itself in checks of the newest run.** Merging only documentation also makes a run of the
  publishing workflows, without results. A check of only the newest run would then hide an earlier failure.
- **Choose test data in which an estimate and the stored figure differ.** They were equal in the test data for trimming, so no test noticed
  when the screen showed the estimate.
- **Give each checking agent its own scratch folder.** Two agents that ran at the same time used the same one.
- **Use a separate worktree when another session may use the folder.** One switched the branch while an
  agent was testing.
- **Search hidden elements too in checks that something is not shown.** React Native Testing Library skips what is hidden from
  screen readers, so a check for a missing table column passed while the column was there.

## Android app

- **Never reject every GPS fix that is earlier than the phone clock.** A phone clock
  running one hour ahead once made the app lose every fix. The
  [app design](../designs/android-app-v1.md) describes the few comparisons between the
  two clocks that are intended; keep those.
- **Set the time and time zone in UI tests after importing React Native Testing
  Library.** The import resets Jest's fake clock. Advance time in steps of one second.
- **Do not compare a time from a server with the phone clock.** A phone clock that ran ahead hid shared
  links (removed in 1.4.0) that were still online. Store times that the app compares by the clock of the phone.
- **List Expo config plugins written in TypeScript as `./plugins/x.ts`.** Importing
  them in `app.config.ts` fails.

- **Do not count time while the app is not visible as a failure.** Android then draws nothing, so a time limit on
  drawing ran out and showed an error.
- **Data at equal times tells how long a run took.** Points of a route and rows of a chart gave away a time that the runner
  had turned off. Resample what is shared at equal distances.
- **State that must survive another screen belongs above it.** The map switch of an activity was lost when the share
  screen took its place.
- **When a page can be opened from a new place, check every way out of it.** Settings could be opened from an activity, and a button deep
  behind it, "To activities", then went to the wrong page.
- **Give a screen that stays open behind another one a back handler that never changes.** An inline function made it listen again after
  the page in front, so the back button closed the wrong one.
- **A field that a password manager must read has to stay editable.** Android leaves a field with `editable={false}` out of
  Autofill. Undo changes to a fixed text instead.
- **Tell Autofill what happened before the fields disappear.** Android takes fields that leave the screen for a form that is done,
  and could offer to save a wrong password.
- **Never hold a lock while a picker or share menu is open.** If Android destroys the
  screen meanwhile, Expo's promise never settles and the lock stays forever.
- **Mark background work as done only after its result is saved.** Runs were marked first, so closing the app halfway would have
  left them without a moving time. Count the attempts instead, so that a crash still does not repeat at every start.
- **Test a rollback by failing the second write.** A test that fails the first write also passes without a transaction.
- **Made-up GPS jitter must not repeat within the measured time.** Jitter with a period of 3 seconds fell exactly in a window of 15
  seconds, so the speed was always 0 and a missing limit was not noticed.
- **Look at a layout in its fullest state on the smallest phone.** The recording screen was checked while recording, but only did not
  fit in a pause, with one more button.
- **A dialog with more than one paragraph must scroll.** With the largest text, both buttons of a confirmation were below the screen.
- **Calculate a layout with Yoga when there is no phone.** An empty space below two tiles showed only on a phone: a browser and Jest do not
  have the layout of React Native. The package `yoga-layout`, outside the repository and with `Errata.All`, did show it.
- **When a word must disappear, search all translation files for it in a test.** A replacement by script skipped a text that
  started with a capital, and no test looked at that text in Dutch.
- **State that belongs to a list must reset with the list.** The page of the images stayed at the last one after all were removed, so the title was wrong
  when others were added. Test removing everything and adding again.
- **A native package can report success for a file that was cut off.** `expo-image-manipulator` does not say that the storage was full. Check the end of a file
  that must be complete, and let the test double fail in that way too.
- **A preview that is drawn separately needs its own test.** The shared image was tested, but the layer below the finger could show another crop, or no route,
  without a failing test. Compare both.
- **Test the line where a screen passes data to a rule.** The rules for labels in GPX files and in the image were tested, but the screens
  could pass nothing or the wrong names without a failing test.
- **Test what a chart draws, not only its points.** The points and the text of the statistics chart were tested, but the lines could be upside
  down or have the wrong scale without a failing test.
- **After a change in `src/app/src/core/`, also test `src/web`.** The test dashboard uses that code. The plan for labels did not
  mention it, so only GitHub found that a test failed.
- **Try an import with real data outside the repository, and compare the totals.** Strava's route files still have what the runner cut off, so distances were up to
  twice as long. No made-up file showed that. Report only totals of real data.
- **Work that uses the same hidden tables must share one queue.** A restore from the cloud had its own queue, so cleaning up after an import could have deleted
  what it had just added.

- **Let a pull request use the same steps as a release.** Signing without network ran only after the merge. The newer `sudo` of
  Ubuntu 26.04 no longer keeps the environment, so the release of 1.4.0 failed there, while all checks of its pull request passed.

- **Remove the line that a new test protects, and see the test fail.** Some new tests of the import could not fail: a point far in the future also had an
  impossible place, and the storage of the test double stayed full after a file was deleted.

## Windows

- **In PowerShell 5.1, use `[IO.File]::ReadAllText` for files that may be empty.**
  `Get-Content -Raw` returns null for them.
