# Spec: Add slugs to workflow artifact names

- **Status:** approved
- **Date:** 2026-12-23
- **Approved by:** User
- **Approval date:** 2026-12-23
- **Preceding:** [intent.md](intent.md)

## Scope and requirements

- Name intent directories `intent-NNN-<slug>` and ADR files
  `adr-NNN-<slug>.md`, with a short, descriptive, lowercase slug made of
  letters, numbers, and hyphen-separated words.
- Retain the three-digit number as the identifier. A different slug must not
  permit reuse of a number.
- Update the workflow and repository instructions to use the naming rules.
- Apply the naming rules to existing artifacts:
  - `intent-001` becomes `intent-001-ai-sdlc`.
  - `intent-002` becomes `intent-002-docker-compose`.
  - This intent uses `intent-003-artifact-naming`, as confirmed by the owner.
  - `adr-001-draf-architecture-baseline.md` is renamed
    `_architecture-overview.md` by intent-005.
- Update any affected references while preserving artifact contents, status,
  approvals, and IDs.

## Acceptance criteria

- All current intent directory and ADR file names follow the documented rule.
- The workflow and repository instructions use the same naming format.
- Relative Markdown links to workflow artifacts resolve after renaming.
- No application behavior changes.

## Design and data impact

Only documentation paths, naming instructions, and references are affected.

## Security and privacy

No secrets or application data are involved.

## Unresolved concerns

None.
