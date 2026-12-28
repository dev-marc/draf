# Plan: Upload releases and the store page to Google Play

Intent: [intent.md](intent.md)

## Affected parts

| Part | Change |
|---|---|
| `src/store/` | New: icon, and for each language the texts, release notes, feature graphic and screenshots |
| `scripts/store.mjs` | New: the rules of Google, the check of new release notes, and the text of the comment |
| `scripts/google-play.mjs` | New: signing in and the three uploads |
| `.github/workflows/google-play.yml` | New: check and comment on a pull request, the store page, and production |
| `.github/workflows/android.yml` | Checks the release notes, and a last job that uploads to the closed test |
| `docker/android-build/README.md`, `.docs/workflows/ai-sdlc.md`, `README.md`, ADR 011 | Documentation |

## Steps

1. The store page and its rules, with tests.
2. The uploads, with tests against an imitation of Google's API.
3. The workflows and the documentation.
4. Checks and review.

## Risks

- **The key leaks:** it is only in two GitHub environments that accept `main`. No package or action from others runs in a job that has it. Its
  value, the access token and full answers of Google are never printed.
- **Something is published by accident:** all changes are collected in one edit at Google and only visible after the last request. The store page
  and production need the environment that asks the owner.
- **The closed test gets an old version:** a lower build number than the one there is refused.
- **A review is cancelled:** each commit asks Google to refuse instead.
- **The imitation differs from Google:** it is based on Google's description of the API. The first real upload shows whether it is right.

## Choices during the build

- Only PNG files: one type is enough, and the supplied images are PNG.
- The owner types the version for production, so that a newer version in the closed test does not go along by accident. GitHub then also
  asks for approval, because the key for production is in the protected environment.
- The pipeline compares the store page with Google by the fingerprint of each image. If Google gives another fingerprint than that of the
  file, the upload says so, and GitHub would ask for approval more often than needed.

## Check

`reviewer` and `tester`, separately: this is a new feature that touches the release and a secret.

Verification: `node --test scripts/*.test.mjs`, `node scripts/store.mjs check` and `check-release`.

## Phones only

After the checks, the owner chose to present Draf for phones only. The 24 tablet screenshots are gone. The scripts still know the
tablet folders: an empty one makes the pipeline remove what is at Google, and the choice can be undone by adding images. `reviewer` checks
this alone: it is small, and the uploads do not change.

## Result

`node --test scripts/*.test.mjs`: 80 passed, none failed or skipped. `store.mjs check` and `check-release` pass, and the images are
the same as the supplied ones.

- `reviewer` rejected the first version: a build that was only a draft, stopped or partly released in Google Play counted as done.
  It approved the fix.
- `tester` found no mistake in how it works, but rejected the tests: several deliberate breaks went unnoticed. It approved after
  these were filled. After that, only one test and one sentence in the build guide were added.
- While filling them, the check of the release notes was found to pass without version tags. It now fails.

Known limits:

- Nothing has run against the real Google Play. The first release after the merge does that.
- If Google's fingerprint of an image is not that of the file, the upload says so. Comparing with the last upload in Git, as the intent
  mentions, is not built.
- Images with transparency are not refused. The supplied ones have none.
- The comment on a pull request stays when a later push undoes every change to the store page and its scripts.

Pull request: [#29](https://github.com/dev-marc/draf/pull/29)
