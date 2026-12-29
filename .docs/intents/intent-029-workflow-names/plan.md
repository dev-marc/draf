# Plan: Descriptive names for the workflows

Intent: [intent.md](intent.md)

## Affected parts

| Part | Change |
|---|---|
| `.github/workflows/*.yml` | The names of the workflows and jobs |
| `.github/workflows/google-play-production.yml` | New: production, moved out of `google-play.yml` |
| `scripts/version.mjs`, `scripts/security.mjs` | Messages that name a workflow |
| `scripts/workflows.test.mjs` | New: the names and what looks them up. Runs for a pull request that changes any workflow |
| `scripts/google-play.test.mjs`, `scripts/site.test.mjs` | The rules for production, and the names of the badges |
| `README.md`, `docker/android-build/README.md`, `infra/README.md` | Badges and guides |
| `src/store/*/release-notes.txt` | New notes, because changing `android.yml` makes a release |

## Steps

1. Names, production in its own workflow, and everything that refers to a name.
2. Tests and guides.
3. Checks and review.

## Risks

- **Something looks up an old name and finds nothing, without an error.** GitHub starts the package scan by the name of the app workflow, and
  the scan finds the job for the packages by its name. A test compares both.
- **Production gets easier to start by accident:** the new workflow only starts by hand and requires a version. `main`, the environment with
  approval and the check before it stay.
- **The build number starts again,** because `android.yml` gets another name: 1000 is added to the run number instead of 3. A test guards
  this number.
- **A file is looked up by its old name:** a test compares the file names with the names of the workflows, and checks the links to workflows
  in the workflows, scripts and guides.

## Choices during the build

- The release notes say that nothing changes in the app. The next change of the app, with which this is merged, replaces them.
- The internal names of jobs in the files stay, such as `google-play-test`. Only what GitHub shows changes.

## Check

`reviewer` and `tester`: the change is small, but it moves the job that can release to production with the Google key.

## Result

- `node --test scripts/*.test.mjs`: 82 passed, 0 failed. `store.mjs check` and `check-release` pass.
- `reviewer`: rejected the first version, because the test of the names did not run for each pull request that changes a workflow. Approved after
  one fix.
- `tester`: found the same in the first version and approved the fixed one.
- Known limits: no test compares the concurrency groups of the store listing and production, or searches guides and messages for old names.

**File names, added later:** all 92 script tests pass, two of them new: the build number, and the file names with the links to them. `reviewer` and
`tester` approve. The tests find an old file name in a link or a lookup, but not in plain text or a message.

Pull request: [dev-marc/draf#30](https://github.com/dev-marc/draf/pull/30)
