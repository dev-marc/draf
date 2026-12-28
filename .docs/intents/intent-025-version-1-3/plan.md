# Plan: Version 1.3

Builds [intent-025](intent.md), with [ADR 013](../../adr/adr-013-type-of-activity-is-always-shared.md).

## Affected parts

| Part | Change |
|---|---|
| `src/app/src/core/activityType.ts`, `activityIcons.ts` | The five types: speed limit, unit, name, GPX type and icon. Also used by the page of shared links |
| `src/app/src/core/` | The recorder and analysis use the limit of the type; names, GPX, exports, the cloud backup, Statistics and sharing know the type |
| `src/app/src/data/sqlRunStore.ts` | Schema version 8: `runs.type`, and saving a type together with its figures |
| `src/app/src/ui/`, `App.tsx` | Choosing and changing the type, icons, speed, blocks in Statistics, the rocket |
| `src/app/src/locales/`, `src/web/share/` | Wording, icon and speed |
| `src/site/`, `README.md`, style guide, other documentation | Slogan, heading, wording, preview images |
| `scripts/version.mjs` | `SERIES` becomes `1.3` |

## Steps

1. Add the types, the column and the limits, then names, files and sharing.
2. Change the screens of the app, and then the page of shared links.
3. Change the wording, the website and the preview images.
4. Add tests and update the documentation.

## Risks

- **Stored activities:** the update only adds a column with Road running as its value. Tests update older databases and compare.
- **Figures that do not match their type:** the type, distance and moving time are saved in one transaction.
- **Older versions:** the file formats keep their version, because older versions ignore a field that they do not know.
- **Privacy:** the shared data gets exactly one new field. Tests compare all fields with everything turned off.
- **Links from before 1.3:** they have no type. The page then shows no icon and min/km, as before.

## Check

By `reviewer` and `tester`, because this is a new feature that changes recording, stored activities and sharing.

## Result

Checked at `63b5b38`. All passed, none skipped:

| Check | Passed |
|---|---|
| App: unit tests, interface tests | 486, 289 |
| Web pages | 133 |
| Scripts and website | 45 |
| Type checks, web builds, local containers | yes |

Both agents rejected the first version and approved it after one fix. The page of a shared link still said "Run laden…" in Dutch,
and no test noticed a type and its figures being saved apart, or sharing with the old type.

Not checked: the app on a phone. After a restore from a cloud backup in which an activity has another type, that backup keeps its own
type if the phone has Road running and no longer knows what it uploaded. Names already had the same limit.

Pull request: [#26](https://github.com/dev-marc/draf/pull/26)
