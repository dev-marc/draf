# Plan: Write a short project README

- **Status:** approved
- **Date:** 2026-12-23
- **Approved by:** @avans-marc
- **Approval date:** 2026-12-23
- **Preceding:** [spec.md](spec.md)

## Affected components

- Root `README.md`, to be added.
- This intent folder: `intent.md`, `spec.md`, and `plan.md`.
- Existing component READMEs are referenced, not rewritten.

## Implementation

1. Record this change in `intent.md` and `spec.md`.
2. Add a short root README with:
   - A one-paragraph project overview.
   - A concise component list covering Android, web, API, processing, and
     Docker local development.
   - A local development section using `docker compose up --build`.
   - Links to the Android and Docker build guides and existing web guidance.
3. Keep Azure and ingestion features qualified as intended or proposal-level
   unless confirmed by the current repository state.

## Verification

- Check the README for concise scope and accurate commands.
- Verify relative links to existing files resolve.
- Run `git diff --check`.
- No application build or test is required for this documentation-only change.

## Risks and alternatives

- Avoid duplicating detailed setup instructions that can drift from existing
  component documentation.
- Avoid describing unimplemented architecture as operational behavior.

## Review results

- Added a concise root README with project scope, component list, local
  startup command, and Android build links.
- Existing relative documentation links resolve.
- `git diff --check` passed.
- No application build or test was needed for this documentation-only change.
