# Spec: Convert the architecture baseline to an overview

- **Status:** approved
- **Date:** 2026-12-23
- **Approved by:** @dev-marc
- **Approval date:** 2026-12-23
- **Preceding:** [intent.md](intent.md)

## Scope

- Rename ADR 001 to `_architecture-overview.md`.
- Convert ADR 001 from a decision-heavy baseline into an architecture
  overview that summarizes the system and links to subsequent ADRs.
- Add ADR 002 to record Azure Storage as the persistence mechanism,
  superseding the PostgreSQL proposal for unimplemented work.
- Use Azurite for local development and Azure Blob Storage, Table Storage,
  and Queue Storage as the available solution services.
- Update directly related architecture documentation and README links.

## Observable requirements

- ADR 001 identifies itself as an overview, not a baseline or a catch-all
  decision record.
- ADR 002 explicitly records the decision, alternatives, consequences,
  and relationship to unimplemented architecture.
- ADR 002 does not claim a detailed table, partition, or blob layout that
  the owner has not selected.
- The architecture proposal no longer presents PostgreSQL as the selected
  persistence mechanism.
- The README links to ADR 001's overview, and the overview links to ADR 002.

## Acceptance criteria

- ADR and intent filenames follow the repository naming convention.
- Relative Markdown links resolve.
- No PostgreSQL persistence statement remains in directly related
  architecture documents, apart from a historical amendment or explicit
  supersession note.
- No application code or configuration changes.
- `git diff --check` passes.

## Design and data impact

Documentation and architecture decisions only. Azure Storage replaces
PostgreSQL for future run metadata, raw files, queues, and processing state.
Final partition keys, blob paths, entity schemas, indexes, retention, and
local service topology remain to be designed and recorded separately.

## Security and privacy

The ADRs must preserve identity-owner isolation, deletion, and 404 behavior
as requirements. They must not introduce secrets or real run data.

## Unresolved concerns

None; detailed storage layout is deferred to later ADRs or implementation
decisions.
