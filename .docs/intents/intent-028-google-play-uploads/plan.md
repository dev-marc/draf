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
