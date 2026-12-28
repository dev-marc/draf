# Plan: Version 1.3.6

Belongs to [intent-027](intent.md).

## Affected parts

| Part | Change |
|------|--------|
| `src/app/src/data`, `src/app/src/core` | Column `description`, one `editRun` for type, name and description, backup, GPX, sharing, image layout |
| `src/app/src/ui` | Bar and menu of the activity page, edit window, map without switches, screen before Start, image screen |
| `src/web/share` | Description on the page of a shared link |
| `src/site` | Example of the recording screen, privacy page, in both languages |
| `src/app/app.config.ts`, `docker/android-build` | Package name `run.draf.app` |
| `README.md`, `.docs/designs`, `docker/android-build/README.md` | Documentation |

## Steps

1. Storage and core, with tests.
2. Activity page, edit window and sharing.
3. Recording screen and "Show once".
4. Page of a shared link, website and documentation.
5. Screenshots, checks and review.

## Risks

- **Stored activities:** the migration only adds an empty column. A test starts from the database of the version before.
- **Partly saved edits:** type, name and description are saved in one transaction. A test makes the last write fail.
- **Location before Start:** the map asks OpenStreetMap for the area only when the runner turned the map on.
- **"Show once" that stays on:** it belongs to one visit or recording, and tests check the next one.
- **Package name:** activities do not move by themselves. The owner knows this and does not want an explanation on the install page; the pull request says it.

## Check

`reviewer` and `tester`, separately: this is a new feature that touches stored runs, the recording screen, privacy and sharing.

## Result

All passed, none skipped:

| Check | Passed |
|---|---|
| App: unit tests, interface tests | 532, 327 |
| Web pages | 138 |
| Scripts and website | 46 |
| Type checks, web build of shared links | yes |

- During the build the owner asked for the package name `run.draf.app`, and for no explanation about older versions on the install page.
- `reviewer` and `tester` approved the first version. The tester broke the code on purpose 20 times; the tests noticed 18. One of the
  other two has no effect. The other was the way back from a restore, for which there was no test.
- That test showed a mistake: "To activities" after a restore went back to the activity or to the screen before Start when the settings
  were opened from there. It now goes to the list. `reviewer` approved this too.
- Before Start, "Map settings" is next to "Show once" instead of below it, so that it fits a small phone with a message.
- After trying the test app, the owner asked for the date above the description and for "Snelheid" instead of "Beweegsnelheid", which
  broke in the middle of the word. Both also apply to the page of a shared link.
- The owner also asked that the page of the activity opens after stopping a recording. Tests that expected the list there were changed.
- The app screens were viewed in a browser at 360 × 640, not on Android.

Not checked: the app on a phone, with the real map, GPS, keyboard, large text and screen reader, and an Android build.

Pull request: [#28](https://github.com/dev-marc/draf/pull/28)
