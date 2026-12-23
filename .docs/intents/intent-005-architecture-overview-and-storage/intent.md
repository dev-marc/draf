# Intent: Convert the architecture baseline to an overview

- **ID:** intent-005
- **Status:** approved
- **Date:** 2026-12-23
- **Approved by:** @dev-marc
- **Approval date:** 2026-12-23

## Problem

The architecture baseline currently records several decisions as one
baseline and still describes PostgreSQL as the persistence mechanism,
including in a proposal for work that is not implemented.

## Desired outcome

- Retitle ADR 001 as an architecture overview that links to accepted
  subsequent ADRs and clearly separates overview information from decisions.
- Add a subsequent ADR replacing PostgreSQL with Azure Storage for
  persistence of run data and raw uploads.
- Update directly related architecture documentation and the README link.

## Affected users or systems

- Contributors reviewing architecture decisions.
- The future API and processing implementations.
- Readers of the root README and architecture proposal.

## Constraints and exclusions

- Document only the persistence decision; do not implement persistence.
- Preserve existing accepted decisions that are not being changed.
- Existing intent and ADR contents remain versioned and linked.
- Do not alter application code.

## Open questions

- ~~What Azure Storage organization and table model should be used?~~
  Answered: use Azure Storage services for the whole solution, with Azurite
  locally. Blobs, tables, and queues are available; the detailed organization
  and schema remain implementation decisions.
