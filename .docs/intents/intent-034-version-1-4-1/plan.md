# Plan: Version 1.4.1

## Affected parts

| Part | Change |
|---|---|
| `src/app/src/core/labels.ts` | What a label is: length, unwanted characters, capitals, order, the standard labels |
| `src/app/src/data/sqlRunStore.ts` | Schema version 11 with `labels` and `run_labels`; making, hiding, deleting and counting labels |
| `src/app/src/core/` | Labels in `editActivity`, exports, cloud files, GPX files, share choices and the layout of the image |
| `src/app/src/ui/` | Labels in the list, on the activity page and in the edit window; `LabelsScreen` behind the settings; the switch and the image |
| `src/web/` | Only test data: it uses the GPX code of the app |
| `src/store-images/`, `src/store/` | Labels on the screens, release notes and full description |
| `src/site/` | Privacy page, in English and Dutch |
| Documentation | App design, ADR 018 |

## Steps

1. Rules and storage, with tests of the update from 1.4.0.
2. Exports, cloud backup and GPX.
3. Screens and texts in both languages.
4. Image and share switch.
5. Store images, website and documentation.

## Risks

- **Stored runs:** the update only adds two tables. The table `runs` does not change.
- **Restoring that is cut off:** labels are added to the list in the same transaction that shows the restored runs, so nothing stays behind.
- **Deleting a label while a backup is uploading:** affected runs get the same state as after another edit, so they are uploaded again.
- **An activity that is open behind the settings** would show a deleted label. The page reads the activity again when it returns.

## Choices during the build

- The standard labels are stored and exported as `draf:race` and `draf:recovery`, so that another phone shows them in its own language.
- A label that was typed but not yet added with "Add" is also saved with Save, so that it is not lost. If the runner chooses
  a third label instead, the text stays in sight below the message about the maximum, and is not saved.
- Labels that are too wide for two rows on the image are cut with dots. That only happens with very wide characters.

## Check

`reviewer` and `tester`: this is a new feature that touches stored runs, the backup and privacy.

## Verify

Unit and interface tests, the scripts for the website and store images, and the real screens in a browser through `react-native-web`, at 320 and 360 wide.

## Result

- `reviewer` and `tester` approve, after two fix attempts. The tester found lines that no test guarded, and the reviewer a difference from mockup 5. All fixed.
- Passed: 509 unit and 336 interface tests of the app, 95 of the test dashboard and 100 of the scripts.
- Not tested on a phone. The steps for the owner are in the QA report.
- Pull request: [dev-marc/draf#33](https://github.com/dev-marc/draf/pull/33).
