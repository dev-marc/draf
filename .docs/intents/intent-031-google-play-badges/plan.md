# Plan: Badges in the README for the versions in Google Play

Intent: [intent.md](intent.md)

## Affected parts

| Part | Change |
|---|---|
| `scripts/badges.mjs` | New: finds the last versions that were sent, and makes both images |
| `scripts/google-play.mjs` | Tells the workflow which version Google accepted |
| `android.yml`, `google-play-production.yml` | Link the deployment to the release, and publish the website after it |
| `site.yml` | Makes the badges each time the website is published |
| `README.md`, `docker/android-build/README.md` | The badges, and what to do if one is behind |
| `scripts/*.test.mjs` | Tests for all of this |

## How it works

1. A job that sent a version links its deployment at GitHub to that release. If the upload failed or was skipped, there is no such link.
2. Each time the website is published, the last link gives the version. So nothing else has to be stored, and no job gets write access to the code.
3. The job also passes its version on directly, because GitHub can record the link a moment later. The highest of the two counts.

## Risks

- **The website waits for the upload to Google Play** after a release, normally about a minute. It is also published when Google refuses the version.
  The jobs of `site.yml` say so themselves, because GitHub otherwise skips them after a failed job in the calling workflow.
- **GitHub gives no answer:** the website is not published and the old one stays, because a badge would otherwise wrongly say "not yet". The release stays.
- **Until 1.3.8 is sent,** the badge of the closed test says "not yet": the deployment of 1.3.7 has no link.

## Choices during the build

- **Screen readers on GitHub read the name of a badge without the version,** because the README has a fixed text. The image itself has the version.
  The owner approved this on 2026-12-29. The three existing badges have the same limit.

## Check

`reviewer` and `tester`: the change touches the jobs with the Google key.

## Result

- 90 script tests pass, and reading the versions works with the real data of GitHub.
- `reviewer` approved, and `tester` after one fix: GitHub would probably have skipped the website after a refused upload. Tests now also cover the
  steps in the workflows and the command.
- Whether GitHub behaves like this can only be seen in a real release. The steps are in the pull request.
