# Plan: Convert the architecture baseline to an overview

- **Status:** approved
- **Date:** 2026-12-23
- **Approved by:** @avans-marc
- **Approval date:** 2026-12-23
- **Preceding:** [spec.md](spec.md)

## Affected components

- `.docs/adr/adr-001-draf-architecture-baseline.md`, renamed to
  `_architecture-overview.md`.
- `.docs/adr/adr-002-azure-storage-persistence.md`, newly created.
- `.docs/designs/architecture-proposal.md`, updated to reflect the
  superseding persistence decision.
- `README.md`, updated to link to the architecture overview.
- `.docs/intents/intent-003-artifact-naming/spec.md`, updated only if it
  names the old ADR 001 filename.

## Implementation

1. Rename ADR 001 and rewrite it as an overview of components, current
   implementation state, accepted decisions, and the ADR index.
2. Add ADR 002 with Azure Storage as the persistence mechanism:
   Blobs for raw files, Tables for metadata/query state, and Queues for
   processing; Azurite locally. Record that schema and layout remain open.
3. Replace PostgreSQL statements in the architecture proposal with Azure
   Storage equivalents and add a short amendment noting ADR 002 supersedes
   its old persistence and local database details.
4. Update README and historical filename references.

## Verification

- Verify ADR 001 and ADR 002 names and links.
- Search directly related `.docs` and README files for stale PostgreSQL
  persistence claims.
- Run `git diff --check`.
- No application build or test is required.

## Risks and alternatives

- Azure Table Storage may impose query and entity constraints that Table
  Storage implementations will need to address in later ADRs.
- Blob/Table/Queue data is less relationally convenient than PostgreSQL;
  this is intentional for the low-cost personal-use starting point.
- Avoid inventing partition keys, entity schemas, or a local container layout
  before implementation requirements are known.

## Review results

- ADR 001 now serves as an architecture overview and links to ADR 002.
- ADR 002 records Azure Blob, Table, and Queue Storage, with Azurite locally,
  as the unimplemented persistence design.
- The architecture proposal includes a supersession amendment and no longer
  presents PostgreSQL or a database service as the selected mechanism.
- The README links to the ADR 001 overview.
- `git diff --check` passed.
- No application build or test was needed.
