# ADR 001: Azure Storage persistence

- **Status:** Accepted, partly superseded by [ADR 003](adr-003-phone-first-storage.md)
- **Decision date:** 2026-12-23
- **Record date:** 2026-12-23

## Context

Draf needs persistent storage for uploaded GPX files, run metadata and
status, processing results, and processing work. The earlier architecture
proposal included PostgreSQL for this purpose, but PostgreSQL persistence is
not implemented.

## Decision

Use Azure Storage services for the solution's persistence and work-distribution
needs:

- Azure Blob Storage stores raw uploaded files and other binary artifacts.
- Azure Table Storage stores structured run metadata, status, and
  processing-derived entities.
- Azure Queue Storage carries processing work.

Use Azurite for the local development equivalents. The detailed storage
layout, entity schemas, partition and row keys, blob paths, retention,
indexing, and query patterns remain implementation decisions and may be
recorded in subsequent ADRs.

## Alternatives

- PostgreSQL was retained in the earlier proposal, but it is rejected for the
  initial persistence design because Draf does not require a relational
  database and the owner prefers lower-cost Azure Storage services.
- Azure Cosmos DB was not selected because it adds hosting and operational
  cost for the initial personal-use solution.
- SQL Server was not selected for the same reason.

## Consequences

- Raw files and structured state can remain in Azure Storage.
- Application queries must work within Azure Table and Blob API constraints.
- Relational joins and referential constraints move into application logic.
- Ownership, deletion, idempotency, and failure-state behavior must be
  explicit in the API and processor.
- Azurite provides local development without a local PostgreSQL service.

## Scope

This ADR changes the unimplemented persistence mechanism only. It does not
select a schema, define authentication, or replace already accepted API,
Android, web, or processing decisions.

## Supersession

This ADR supersedes the PostgreSQL persistence portions of the earlier
[system design](../designs/system-design.md). PostgreSQL
references in historical proposals should be read only as superseded context.

On 2026-12-24, [ADR 003](adr-003-phone-first-storage.md) superseded these parts of this
ADR: Azure Queue Storage, server-side processing, and storing readable GPX files and
processing results. Blob Storage, Table Storage and Azurite remain the choice, for the
data that ADR 003 describes.
