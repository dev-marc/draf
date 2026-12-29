# Plan: Gear

## Affected parts

| Part | Change |
|---|---|
| `src/core/gear.ts`, `gearIcons.ts` | Kinds, names, starting distance, order, reading from a file; the seven icons of the mockups |
| `src/core/` | Gear in a run, in exports, cloud files, GPX (`keywords`), the image and the choices when sharing |
| `src/data/sqlRunStore.ts` | Schema version 12: `gear`, `restoring_gear` and `runs.gear_id`. Suggestion, totals, hiding, deleting |
| `src/ui/` | Choice before Start and in the edit window, statistics menu, page with gear for Statistics and the settings, window to add, change and delete |
| `src/store/`, `src/store-images/`, `src/site/` | Release notes, description, store images, privacy page |

## Steps

1. Rules, storage and files, with tests.
2. Screens and texts, with tests.
3. Documentation, store page and store images.
4. Compare the built screens with the mockups.

## Risks

- **Stored activities:** the update only adds a column and tables. Tests update older databases.
- **Files that differ about the same gear:** each piece has the time of its last change. The newest counts, and gear on the phone stays as it is.
- **Labels ([intent-034](../intent-034-version-1-4-1/intent.md))** changed the same screens and were merged first. Gear therefore has schema version 12. `keywords` has the
  labels and then the gear, and the image the gear and then the labels.
- **Privacy:** a name of gear can be in an image or GPX file. The image has its own switch. See [ADR 019](../../adr/adr-019-gear-is-shared-by-choice.md).

## Choices during the build

- **Row and icon choice are shared:** the rows of the settings and the icons of the types are now also used for gear. `Input` and `SwitchTrack` are the same as on the
  branch with labels, so that merging stays simple.
- **The page of the months** keeps its place in the code; only its title and the way back changed.

## Verification

Unit, storage and interface tests, tests of the scripts, store images, and the screens drawn in a browser next to the mockups. Not on a phone: see the pull request.

## Check

`reviewer` and `tester`: this is a new feature that changes stored activities and what is shared.

## Result

- `reviewer` and `tester` approve, after one fix attempt. They found that a long name was cut off on a phone of 320 wide, that the button to delete was not red, and
  behaviour that no test covered. All fixed.
- After labels were merged first, both checked the two together again. The tester found four combinations that no test covered. Those tests are added.
- Passed: 566 unit and 363 interface tests of the app, 95 of the test dashboard and 100 of the scripts. The 12 store images are drawn.
- Not tested on a phone. The steps are in the pull request.
- Pull request: [dev-marc/draf#34](https://github.com/dev-marc/draf/pull/34).
