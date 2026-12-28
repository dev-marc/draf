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

To be filled in after the checks.
