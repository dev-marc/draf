# ADR 003: Phone-first storage with optional encrypted services

- **Status:** Accepted, website hosting narrowed by
  [ADR 004](adr-004-github-pages-project-site.md), shared runs changed by
  [ADR 008](adr-008-shared-runs-on-azure.md), local backups changed by
  [ADR 009](adr-009-optional-backup-password.md), cloud backup changed by
  [ADR 010](adr-010-cloud-backup-with-one-password.md), what a shared run contains changed by
  [ADR 012](adr-012-runner-chooses-what-is-shared.md), shared runs ended by
  [ADR 017](adr-017-cloud-api-without-shared-runs.md), the full original on the phone limited by
  [ADR 021](adr-021-runner-can-trim-the-end.md)
- **Decision date:** 2026-12-24
- **Record date:** 2026-12-24

## Context

Runs exist only in the app's database on the phone. Android backup and phone-to-phone
transfer are off, so losing the phone or uninstalling the app loses every run that was
not shared by hand.

The earlier system design solved this by uploading every run
to a server that processes it, after which the app deletes its own copy. That part was
never built. It would have given the owner readable location data of every runner, while privacy
is a main reason for Draf to exist.

Draf is for the owner and a small group who install the APK directly. A wider launch is
not planned, but the design should not rule it out.

## Decision

The phone always keeps the full original of every run. Recording, history and
statistics work without a server. Online features are optional and off by default.

### App and identity

- There is one app version, with the `INTERNET` permission once the first online
  feature needs it. It contacts no server until the runner turns something on, and has
  no analytics or crash reporting.
- There are no accounts and no names or email addresses. The app generates a random
  **personal token** when the runner first turns on cloud backup or statistics. It stays
  the same and can be viewed in the app at any time.
- The app derives separate IDs and access keys from the token for backups and for
  statistics, so stored data does not link the two. The server stores access keys only
  as hashes.
- The app generates a long **passphrase** that encrypts backups. It is shown once, kept
  in Android's protected storage and never sent to the server. A runner can reset it for
  new backups.

### Backups

- **Local:** on request, one AES-256 password-protected zip with a normal GPX file per
  run and neutral file names. It opens with the passphrase, also outside Draf. Because
  GPX files leave out some recorded data, such as accuracy, the zip also holds what a
  complete restore needs.
- **Cloud:** each finished run is encrypted on the phone and uploaded automatically as
  its own file. Turning backup on also uploads existing runs. After a passphrase reset,
  all runs are uploaded again before the old files are removed.
- Cloud backups are deleted after 12 months without contact from the app, or when the
  runner turns cloud backup off and confirms.
- Restoring from the cloud needs the token and the passphrase; restoring a local zip
  needs only the passphrase. A restore adds missing runs and never overwrites or
  duplicates existing ones.

### Shared runs

- A runner can explicitly share a run as a web page that anyone with the link can view.
  The page is in Dutch.
- The shared run is encrypted on the phone. The key is in the part of the link after
  `#`, which browsers do not send to the server, and the page decrypts it in the browser.
- A link lasts 1, 7 or 30 days, 7 by default, and can be removed earlier from the phone.
  It has its own delete key and is not tied to the personal token.
- The start and end of the route are always cut off on the phone, before upload. The
  runner chooses 200, 400 (default), 600, 800 or 1,000 metres and sees a preview. A
  random extra of up to 100 metres is added at each end, never beyond 1,000 metres in
  total. A run that is too short is shared without a map.
- The page shows the map, distance, duration, pace, splits and elevation of the visible
  part only. It leaves out the name, date, time and device.
- The background map comes from OpenStreetMap. The map source is configurable.

### Statistics and dashboard

- Statistics are opt-in and cover only runs recorded after opting in. There is one row
  per run: statistics ID, random run ID, distance rounded to 0.1 km, moving time and
  local date. Uploads are delayed by a random time.
- Opting out deletes all rows of that runner.
- The dashboard is open only to the owner, through GitHub sign-in that the server checks
  on every request. It shows group totals only.
- The owner can also test GPX files there. They are analysed in the browser and are not
  uploaded or stored.

### Deleting a run

After a clear confirmation, deleting a run removes it from the phone, the cloud backup,
the statistics and any shared pages. If the phone is offline, the app does the online
part later. There is no recovery period.

### Architecture

- Run analysis is written once in TypeScript and used by the app and the website. The
  C# analysis is removed once both give the same results on the test files.
- Azure Static Web Apps serves the website. Azure Functions provides the API and daily
  clean-up. Blob Storage holds encrypted backups and shared runs, and Table Storage holds
  statistics and administration. All data is stored in an EU region.
- There is no queue and no processing of runs on the server.
- The target is at most about €5 per month, with a budget alert. Azure budgets do not
  stop spending, so the server enforces size and rate limits and has a switch that stops
  new uploads. Starting values are 1 GB of backup per token and 5 MB per shared run. IP
  addresses used for rate limits are kept briefly and not logged.

### Order

Each step gets its own intent and pull request, and is useful without the later ones:

1. Local encrypted backup and restore, without internet permission.
2. TypeScript analysis, with GPX testing in the browser.
3. Cloud backup with token and passphrase, and deleting runs.
4. Shared run pages.
5. Opt-in statistics and the private dashboard.

## Alternatives

- **Store and process all runs on the server**, as in the earlier design: gives a full
  web history, but the owner could read everyone's routes and the server would need
  accounts and more upkeep.
- **Choose per run what the server stores** (nothing, statistics, map or everything):
  every screen would have to handle missing data.
- **Google Drive and Dropbox APIs:** need sign-in and upkeep per provider. Runners can
  already save the local zip wherever they like.
- **A passphrase chosen by the runner:** often weak enough to guess for anyone who holds
  the encrypted files.
- **Only shared monthly totals, without an ID:** more private, but retries could count
  twice and opting out could not remove earlier runs.
- **A separate offline-only app:** keeps the hard guarantee that nothing can be sent,
  but doubles building and testing.
- **Hosting map data ourselves:** keeps visitors' data away from a third party, but adds
  cost and upkeep.

## Consequences

- The owner cannot read routes from stored backups or shared runs. This still depends on
  the published app and website being honest, and anyone with a shared link can read
  that run.
- Some information stays visible to the server: IP addresses during requests, and the
  number, size and upload time of files.
- Statistics are pseudonymous, not anonymous. The owner can see separate rows in storage
  and may recognise someone in a small group. Average pace can be calculated from them.
  The opt-in screen must say this.
- Trimming makes a home address harder to find, but not impossible.
- OpenStreetMap sees the IP address of visitors to shared pages and the map area they
  load. Its public map server is not meant for heavy use.
- If the phone and the passphrase are both lost, no backup can be read. If the phone and
  the token are both lost, the cloud backup cannot be found and statistics rows cannot
  be removed.
- The release app loses its current guarantee that it cannot send anything once the
  first online feature ships.
- There is no full history in the browser and no sync between phones.
- Without accounts, one person can create many tokens. The upload switch is the last
  resort.

## To check before building

These are open checks, not decisions. If one fails and changes a decision above, the
owner decides again.

- Which libraries can provide the AES-256 zip and the encryption in the app (step 1).
- Whether automatic uploads work reliably in the background (step 3).
- Current Azure prices and plan limits (step 3).
- What the GDPR requires of the owner, including a privacy statement, before other
  people use the online features (step 3).

## Scope

This ADR sets the direction and main choices. Screens, mockups, encryption formats,
storage layout and exact limits are settled in the intent of each step. It changes no
code.

## Supersession

This ADR supersedes these parts of [ADR 001](adr-001-azure-storage-persistence.md):
Azure Queue Storage, server-side processing, and storing readable GPX files and
processing results. Its choice of Blob and Table Storage, and of Azurite for local
development, stays.

It also replaces the upload flow, processor and server-side statistics in the earlier
[system design](../designs/system-design.md), which now follows this ADR.

## Sources

- The owner's answers in the design interview of 2026-12-24.
- [ADR 001](adr-001-azure-storage-persistence.md), the
  [system design](../designs/system-design.md) and the
  [Android app design](../designs/android-app-v1.md).
- [GPX export](../../src/app/src/core/gpx.ts), which shows what GPX files leave out.
- [OpenStreetMap tile usage policy](https://operations.osmfoundation.org/policies/tiles/).
