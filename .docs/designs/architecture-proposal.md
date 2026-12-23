# Draf: architecture proposal

**Status:** Approved by the owner on 2026-12-23. Open questions keep their proposed defaults until answered
**Date:** 2026-12-23. **Facilitator:** Lead. **Input:** Frontend, Backend, Cloud, Security, Tester.

The owner approved this proposal. Unanswered questions retain their proposed defaults until the owner answers them.

**Persistence amendment:** [ADR 002](../adr/adr-002-azure-storage-persistence.md)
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

## 2. Decisions and reasons

| # | Proposed decision | Reason | Cost or alternative |
|---|---|---|---|
| D1 | React Native for the tracking app | Owner decision. A PWA was rejected: it stops GPS with the screen off (partly sourced) | Screens are not shared with the web app. Fallback if background recording fails: a paid library or own Kotlin code |
| D2 | Whole backend on Azure Functions (Flex Consumption), several functions in one project | Owner decision: lowest hosting cost and scalable | Cold starts; Azure Storage throughput and cost require validation |
| D3 | Explicit queue message after upload | Flex supports only the Event Grid blob trigger (Cloud: verified), and an explicit message is easier to run locally | The API must handle a failed enqueue; the timer sweep covers it |
| D4 | One upload endpoint for app and GPX | One pipeline, so the owner's GPX files exercise the production path | Two parsers |
| D5 | Keep raw uploads; version the algorithm | Runs can be reprocessed when filters change | Storage holds location data that deletion must also cover |
| D6 | OIDC code flow with PKCE: Keycloak locally, Microsoft Entra External ID on Azure | Same protocol in both places | Provider behaviour differs; Entra setup to be verified |
| D7 | Dashboard hosting and web sign-in: **to be redesigned** | The earlier plan (API container serves the dashboard) no longer applies | Cloud and Security to compare Static Web Apps options and their cost |

Initial filters: drop points with accuracy worse than 30 m or implied speed above 10 m/s, and apply hysteresis to elevation. GPX usually has no accuracy value, so that filter is then skipped.

## 3. Resolved disagreements

These are the Lead's rulings, open to challenge at approval.

1. **API hosting. Azure Functions, decided by the owner** (replaces the Lead's ruling for Container Apps).
2. **Battery (Frontend: 8% per hour; Tester: 10%). Pass at 10% or less.** The spike is mainly a reliability gate and neither figure is measured. Record the actual value and tighten the limit later if wanted.
3. **Body type (GPX or JSON). Both, on the same endpoint,** selected by `Content-Type`. Each parser maps to one internal model.
4. **Compression (Frontend and Backend: gzip; Security: no gzip uploads).** Allow `Content-Encoding: gzip` as transport only, decompressed as a stream with a hard size cap. Zip or gzip *files* as payload are rejected.
5. **Blob reference (Cloud: path in the queue message; Security: IDs only). IDs only.** The message is `{ "v": 1, "runId": "..." }`. The blob name is server-generated and stored on the run row.
6. **"Invalid upload creates no visible run" against asynchronous processing.** Errors the API can detect immediately return 4xx and create nothing. Errors found by the processor leave a `failed` run that is visible with a reason, has no statistics and is excluded from totals.

## 4. API contract (to be written as OpenAPI)

All routes require authentication. The owner comes from the token, never from the request. Another user's ID returns 404.

| Route | Purpose |
|---|---|
| `PUT /api/v1/runs/{runId}` | Upload. `runId` is a client-generated UUIDv7 |
| `GET /api/v1/runs` (paged), `GET /api/v1/runs/{runId}` | List; detail with status and splits |
| `GET /api/v1/runs/{runId}/points` | Track for map and charts |
| `DELETE /api/v1/runs/{runId}` | Delete run, points and raw blob |
| `GET /api/v1/stats?period=week\|month` | Aggregates |
| `POST /api/v1/analyze` | Test screen: takes a GPX file, returns statistics, stores nothing. Same size and XML limits; requires login outside local development |

Upload bodies:
- `application/gpx+xml`, with query parameter `timeZone` (IANA), because GPX does not carry one.
- `application/json`: `{ schemaVersion, startedAt, endedAt, timeZone, device, segments: [ { points: [ { t, lat, lon, ele, acc } ] } ] }`, where `t` is milliseconds from `startedAt`.

| PUT result | Meaning |
|---|---|
| 202 | Accepted as new, or a `failed` run re-sent and queued again |
| 200 | Same `runId`, same content: already known; returns the status |
| 409 | Same `runId` with different content, or same content under another `runId` (returns `existingRunId`) |
| 413 / 415 / 422 | Too large / unsupported type / invalid |

Status values: `pending`, `processing`, `processed`, `failed`. The app polls run detail and retries uploads with backoff.

## 5. Data model

| Storage area | Conceptual fields |
|---|---|
| Azure Table entities | User identity, run metadata and status, failure reason, source, content hash, blob name, start time, time zone, distance, durations, elevation, algorithm version |
| Run points | Run ID, sequence, segment, time, latitude, longitude, elevation, accuracy; layout in Tables or Blobs to be decided |
| Run splits | Run ID, split number, distance, duration, elevation |

The hash is taken over the decompressed body. The same activity recorded by two sources is not detected as a duplicate. Best efforts get their own storage in a later slice.

## 6. Local Docker and Azure

| Concern | Local (Compose) | Azure |
|---|---|---|
| API | Functions runtime container, **not** the production artifact | Functions Flex Consumption |
| Dashboard | Vite dev server with proxy | To be decided (D7) |
| Processing | `processor` container (Functions runtime) | Functions Flex Consumption, **deployed as code** |
| Blob and queue | Azurite | Storage account |
| Blob/Table/Queue | Azurite | Azure Storage account |
| Identity | Keycloak container | Entra External ID |
| Secrets | gitignored `.env` | Managed identity |
| Delivery | `docker compose up` | Bicep, GitHub Actions with OIDC |

The local processor container is **not** the production artifact: Flex Consumption deploys a code package. CI must build and test that package, and an Azure smoke test must cover host settings that differ. Cap processor instances to protect Azure Storage throughput and cost limits. Cloud estimates USD 15-25 per month (not verified).

## 7. Android spike

Build the smallest app that records and uploads. Run on each test phone:

| Scenario | Conditions |
|---|---|
| A | Three consecutive 90-minute runs, screen off, default battery settings |
| B | One 3-hour run, same settings |
| C | 1 hour with battery saver |
| D | 1 hour while using other apps |
| E | 1 hour in airplane mode, then sync |
| F | Swipe the app from recents during a recording |

**Pass criteria (all scenarios):**
- Recording is never killed, including after F.
- At least 98% of expected 1 Hz fixes.
- No gap longer than 10 s under open sky.
- Distance within 2% of an agreed reference.
- Battery drain of 10% per hour or less.
- Every recorded point arrives on the server exactly once.

**Test phone:** Samsung A56. Samsung battery management is a known risk for background recording, so test with default settings first.

**Known risk:** no React Native option for background recording has been verified on a device. Candidates: `expo-location`, Transistorsoft (paid), or an own Kotlin foreground service. If any criterion fails and cannot be fixed by configuration, move to the next candidate.

## 8. Security must-haves for slice 1

- Deny by default; owner from the token; 404 for other users' data; storage partitioning and processor authorization provide isolation.
- Web: backend-for-frontend with secure cookie and CSRF protection. Android (with the app slice): system browser (AppAuth), tokens protected by Keystore. An expired session never blocks recording.
- Limits on body size (20 MB), decompressed size, point count and request rate.
- XML parsing with `XmlReader` and DTDs prohibited.
- Queue messages carry IDs only; no coordinates in logs.
- No secrets in the repository; managed identity on Azure; EU region.
- Run deletion removes stored entities, derived points and splits, and the raw blob.
- Heart rate is health data (GDPR Art. 9): do not extract or store it as data yet. Kept raw GPX files may still contain it.

Proposed for later, but required before anyone other than the owner uses Draf: account deletion and data export. Privacy zones are required before any sharing feature.

## 9. Testing and delivery

**Test layers:** unit, contract, Compose integration, a few end-to-end, and real-phone tests. A replay CLI sends GPX files through the public ingress and compares against an expectations file.

| Data | Distance | Time | Elevation gain |
|---|---|---|---|
| Synthetic fixtures (in repository) | 0.5% | 1 s | 2 m |
| Owner files | 2% | - | 15% |

Owner GPX files stay outside the repository (`DRAF_GPX_DIR`); `*.gpx` is ignored except synthetic fixtures. Store UTC plus IANA zone and test daylight saving transitions.

**Slice 1: GPX in, statistics on screen, locally in Docker.** Accepted when fixtures pass; 20 or more owner files upload with no lost runs; a duplicate upload yields one run; invalid input behaves as in ruling 6; failures are visible; and the dashboard matches the API.

| Step | Work | Owners |
|---|---|---|
| 0 | Approve proposal, answer blocking questions | Owner |
| 0a | GPX test screen: upload a file, see statistics. No persistent storage, queue or login, local only | Frontend, Backend, Tester |
| 1 | Android spike (can run alongside 2-5) | Frontend, Tester; Security for `url` |
| 2 | OpenAPI contract and upload schema | Backend, Frontend, Lead |
| 3 | Compose environment and CI | Cloud |
| 4 | Processing library and fixtures | Backend, Tester |
| 5 | API, processor, authentication | Backend, Security |
| 6 | Minimal dashboard: run list, detail, weekly and monthly totals | Frontend |
| 7 | Replay CLI and slice 1 acceptance | Tester |
| 8 | Slice 2: app recording and sync | Frontend, Security, Tester |
| 9 | Slice 3: Azure deployment and smoke test | Cloud, Security |

## 10. Unverified

- Background tracking with any React Native option on any device, and the PWA rejection (partly sourced).
- Transistorsoft price.
- AppAuth and Keystore integration from React Native.
- Entra External ID suitability and sign-in options.
- .NET 10 Functions container image tag; Azure prices and service availability per region; the cost estimate.
- Queue and timer behaviour on Flex matching the local container.
- Cost of private networking or of a Static Web Apps linked backend.

## 11. Open questions for the owner

In priority order. Each default applies only if you accept it.

| # | Question | Proposed default |
|---|---|---|
| 1 | ~~Which phones can we test on?~~ Answered: Samsung A56 | - |
| 2 | ~~Only you, or multiple users?~~ Answered: only the owner at first, prepared for multiple accounts | - |
| 3 | ~~Play Store or sideload?~~ Answered: APK, installed directly | - |
| 4 | Is a paid library acceptable if the free options fail? | Ask again with spike results |
| 5 | ~~Serverless API too?~~ Answered: the whole backend | - |
| 6 | GPX files come from Polar. Can you supply distance and elevation figures from Polar, and what is the reference for spike distance? | Use Polar's figures; a measured course or the Polar watch for the spike |
| 7 | Azure subscription and monthly budget? | Stay local until slice 3; budget USD 25 per month |
| 8 | Which region? | West Europe, after checking availability |
| 9 | May Azure Storage use public service endpoints? Private networking adds cost and setup | Public endpoints with TLS and least-privilege identities for test data; decide again before real data |
| 10 | Which sign-in methods? | Email with password |
| 11 | Keep original uploaded files? | Yes, until the run is deleted |
| 12 | Which map tile provider? It can see which areas you view | Decide before step 6; prefer a free EU-hosted option, to be researched |
| 13 | Headline pace on elapsed or moving time? | Moving; show both |
| 14 | Units | Metric only |
| 15 | Is 10% battery per hour acceptable? | Yes |
| 16 | Heart rate, live tracking or audio cues? | None in v1 |
| 17 | Sharing features? | None in v1 |
| 18 | Minimum age, if others will use it? | 16 |
| 19 | ~~Draf or Run Club Zundert?~~ Answered: keep the name Draf, with the style guide's look | - |
| 20 | ~~Interface language?~~ Answered: Dutch first, other languages later | - |
