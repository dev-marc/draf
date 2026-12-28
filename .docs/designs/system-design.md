# Draf: System Design
A brief overview of the system and its components. The decisions behind it are in
[ADR 003](../adr/adr-003-phone-first-storage.md),
[ADR 008](../adr/adr-008-shared-runs-on-azure.md) for shared runs,
[ADR 010](../adr/adr-010-cloud-backup-with-one-password.md) for the cloud backup and, for Azure Storage,
[ADR 001](../adr/adr-001-azure-storage-persistence.md).

This is the target design. Built today: the Android recorder with GPX sharing, local
exports, statistics and an optional map, shared runs with their page and API, images of runs, the
encrypted cloud backup, and a local test dashboard for GPX files. All use the same TypeScript analysis.

## 1. Components and data flow

A run is any activity: running, a bootcamp, walking, cycling or swimming outdoors ([intent-025](../intents/intent-025-version-1-3/intent.md)). The phone keeps the full original of every run. Every arrow that leaves the phone is
optional and off until the runner uses it.

```mermaid
flowchart LR
  App["Android app<br/>keeps all runs"] -->|"zip, with a password by default"| File[("File chosen<br/>by the runner")]
  App <-->|"encrypted runs"| API["HTTP API<br/>Azure Functions"]
  App -->|"encrypted shared run"| API
  App -->|"opt-in statistics"| API
  App -->|"map tiles, on request"| OSM
  API <-->|"encrypted files"| Blob[("Blob Storage")]
  API <-->|"statistics, administration"| Tables[("Table Storage")]
  Share["Shared run page"] -->|"fetch encrypted run"| API
  Share -->|"map tiles"| OSM["OpenStreetMap"]
  Dash["Private dashboard<br/>GitHub sign-in"] -->|"group totals"| API
```

| Component | Design |
|---|---|
| Android app | React Native (owner decision). Records runs with a foreground service, stores them in SQLite, and trims and encrypts on the phone before anything is uploaded. See the [app design](android-app-v1.md) for what version 1 does. |
| Shared run page | A public web page in React and MapLibre. Decrypts the run in the browser with the key from the link. |
| Dashboard | A private web page in React, Vite, TanStack Query and Recharts. Shows group totals from the opt-in statistics to the owner only. |
| GPX test screen | A page behind the owner's sign-in that analyses a GPX file in the browser. Uploads and stores nothing. |
| Analysis | One TypeScript implementation for the app and the website. See `src/app/src/core/analysis/`. |
| API | .NET 10, Azure Functions (isolated worker) with HTTP triggers. Checks access and limits, and stores and returns encrypted files and statistics. It cannot decrypt runs. |
| Clean-up | A lifecycle rule of Blob Storage deletes expired shared runs and old upload counters. The API deletes inactive cloud backups itself, during a request, at most once a day. |
| Data | Azure Blob Storage for encrypted backups and shared runs, and Azure Table Storage for statistics and administration, in an EU region. Azurite for local development. |
| Languages | English first in the web app and the Android app, with a complete Dutch translation that cannot be chosen yet. All interface text comes from translation files, so languages can be added without code changes to screens. The API returns codes and numbers, not sentences. |

The web pages are styled from [`style-guide.html`](style-guide.html), under the name
Draf, and hosted on Azure Static Web Apps. The public project website in
[`src/site/`](../../src/site/) is separate: plain HTML, hosted on GitHub Pages
([ADR 004](../adr/adr-004-github-pages-project-site.md)).

**Backup flow.** One password gives the phone the address of the backup, the access to it and the key.
The server gets the first two and never the password. The app encrypts each finished run and uploads it as
its own file, and tries again when it is opened if that fails. The phone always keeps its copy. Restoring
downloads the files, decrypts them on the phone and adds the runs that are missing.

**Sharing flow.** The app trims the route unless the runner turned that off, adds the statistics of
the whole run, encrypts both and uploads them. The key is only in the link, after the `#`. The API
refuses a link once it has expired. An image is made on the phone, and only shows the same visible part.
