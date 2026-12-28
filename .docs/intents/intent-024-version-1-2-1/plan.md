# Plan: Version 1.2.1

Builds [intent-024](intent.md).

## Affected parts

| Part | Change |
|---|---|
| `src/app/src/data/sqlRunStore.ts` | Schema version 7: `runs.moving_s`, and every run is analysed again in the background |
| `src/app/src/core/` | The analysis stores the moving time; Statistics adds it up; exports leave it out; a run without altitude data has no choice for elevation |
| `src/app/src/ui/` | The list, Statistics, the page of an activity, the share screen and the image |
| `src/app/src/locales/`, `src/web/` | One set of names for time and pace, also on the test dashboard |
| `src/site/` | Roadmap, the swapped screens and the menu for phones |
| `.github/workflows/`, `README.md`, `docker/android-build/README.md` | "Own code" becomes "Security", and the badges |

## Steps

1. Store the moving time, and use it in the list and Statistics.
2. Give the page of an activity its new order and names, and hide elevation without data.
3. Change the website, and then the workflow and badges.
4. Add tests and update the app design.

## Risks

- **Stored runs:** the update adds a column and does not touch points, distances, links or backups. Tests update databases of
  older versions and compare them.
- **Different figures for one run:** the list only has rounded figures. The app therefore calculates the moving pace everywhere
  from the stored moving time and distance. The analysis itself does not change, so it still matches the reference results.
- **A release that waits for the wrong workflow:** a test compares the file and names in the README, the workflows and the
  release check.
- **A menu without scripts:** the menu stays an ordinary list of links after the button. It is tested in a browser on all pages.

## Check

By `reviewer` and `tester`, because this changes how runs are stored and what is shared.

- The checks: type checks, unit tests and interface tests of the app; tests and build of the web pages; tests of the scripts.
- In a browser: all six pages at 320, 390, 760, 761, 900 and 1300 px, with the menu opened by keyboard and closed by click.
- The Android build runs on GitHub, for the pull request.

## Result

Checked at `5a5e584`. All passed, none skipped:

| Check | Passed |
|---|---|
| App: unit tests, interface tests | 459, 273 |
| Web pages | 130 |
| Scripts and website | 45 |
| Type checks, web builds, the menu in a browser | yes |

Both agents rejected the first version and approved it after one fix. The reviewer found that a run kept its dash when Android
closed the app during the analysis. The tester found a check for the column "Climb" that could not fail. After three attempts
that were cut off or could not be saved, a run keeps its dash until the runner opens it.

Not checked: the app on a phone, and the badge "Security", which first runs on `main`.

Pull request: [#25](https://github.com/dev-marc/draf/pull/25)
