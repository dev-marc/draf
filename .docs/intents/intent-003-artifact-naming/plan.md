# Plan: Add slugs to workflow artifact names

- **Status:** approved
- **Date:** 2026-12-23
- **Approved by:** User
- **Approval date:** 2026-12-23
- **Preceding:** [spec.md](spec.md)

## Affected files and folders

- `.docs/workflow/ai-sdlc.md`, `AGENTS.md`, and
  `.github/copilot-instructions.md`.
- The existing `intent-001`, `intent-002`, and naming-change intent folders.
- The existing ADR already follows the proposed naming format.

## Implementation

1. Update the workflow with the shared slug format and numbering rules.
2. Update both repository instruction files to match.
3. Rename the three intent folders as specified, preserving their files,
   statuses, and approvals. Use identifier `003` for the naming change as
   subsequently confirmed by the owner.
4. Update any affected references, without modifying historical IDs or
   unrelated application changes.

## Verification

- Check every current intent folder and ADR filename against the naming rule
  and verify that numbered identifiers are unique.
- Verify that the expected artifacts and their relative Markdown links exist.
- Compare the existing intent files before and after the move.
- Review the diff and whitespace; no application tests are needed for this
  documentation-only change.

## Risks

`intent-002` contains untracked work; move it intact and do not stage or
overwrite it. Renames can break external links outside the repository; those
cannot be checked here.

## Review results

- All three intent folders and the existing ADR follow the naming rule;
  intent folder numbers match their recorded IDs.
- Relative Markdown links in the workflow documentation and instruction
  files resolve.
- Existing intent contents were preserved, including a concurrent approval
  attribution edit.
- `git diff --check` passed. Application tests were not run for this
  documentation-only change.
