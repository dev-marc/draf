# Draf: architecture proposal

**Status:** Approved by the owner on 2026-12-23. Open questions keep their proposed defaults until answered
**Date:** 2026-12-23

The owner approved this proposal. Unanswered questions retain their proposed defaults until the owner answers them.

**Persistence amendment:** [ADR 002: Azure Storage persistence](../adr/adr-002-azure-storage-persistence.md)
supersedes the proposal's PostgreSQL persistence details. The selected
mechanism is Azure Storage, with Azurite locally. Detailed table, blob, and
queue layouts remain to be designed.

## 1. Components and data flow

```mermaid
flowchart LR
  App["Android app<br/>React Native"] -->|"PUT run (JSON)"| API
  CLI["GPX bulk CLI"] -->|"PUT run (GPX)"| API
  Web["React dashboard"] <-->|"cookie session"| API["HTTP API<br/>Azure Functions"]
  API -->|"1. raw file"| Blob[("Blob storage")]
  API <-->|"2. run entities, queries"| Storage[("Azure Tables")]
  API -->|"3. runId"| Q[["Storage Queue"]]
  Q --> Proc["Processor<br/>Azure Function"]
  Blob --> Proc
  Proc -->|"points, splits, stats, status"| Storage
  Sweep["Timer function"] -->|"re-enqueue stuck runs"| Q
  Q -.->|"repeated failure"| Poison[["Poison queue: mark failed"]]
```

| Component | Proposal |
|---|---|
| Android app | React Native (owner decision). A native Android foreground service records the run; the library, or an own Kotlin module, is chosen in the spike. Uploads after the run finishes. |
| Dashboard | React, Vite, TanStack Query, Recharts, MapLibre. Statistics are computed server-side. Styled from [`.docs/design/style-guide.html`](style-guide.html), under the name Draf. |
| Languages | Dutch first in the web app and the Android app. All interface text comes from translation files, so languages can be added without code changes to screens. The API returns codes and numbers, not sentences. |
| GPX test screen | A page in the web app: upload a GPX file and view its statistics. Uses the same `Draf.Processing` library but stores nothing and creates no run (assumed meaning of "outside of the ingress"). |
| API | .NET 10, Azure Functions (isolated worker) with HTTP triggers. Authenticates, validates cheaply, stores, enqueues, serves queries. |
| Processing | Azure Functions (isolated worker), queue and timer triggers, calling a pure `Draf.Processing` library. |
| Data | Azure Blob Storage for raw files, Azure Table Storage for metadata and processing results, and Azure Queue Storage for work. |

**Upload flow.** The API hashes the body, writes it to a blob with a server-generated name, creates the run state as `pending`, enqueues the `runId` and returns 202. The processor looks up the owner and blob name in Azure Storage, parses, filters, and writes points and statistics. It is idempotent. The app deletes its local copy only when the run reports `processed`.
