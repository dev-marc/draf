# Intent: Add slugs to workflow artifact names

- **ID:** intent-003
- **Status:** approved
- **Date:** 2026-12-23
- **Approved by:** User
- **Approval date:** 2026-12-23

## Problem

Intent folder names identify their sequence but not their subject. ADR names
already include a descriptive title, but the naming rules should consistently
specify a short slug for both kinds of artifact.

## Desired outcome

Define a short-slug naming convention for intent folders and ADR files, and
apply it to the existing artifacts while preserving their identifiers and
contents.

## Affected users or systems

Contributors and assistants locating or creating intent and ADR artifacts.

## Constraints and exclusions

- Keep each intent's three artifacts together and preserve existing approvals.
- Preserve numbered identifiers and update affected references.
- Leave already-compliant names unchanged.
- Do not change application behavior or unrelated work.

## Open questions

None.
