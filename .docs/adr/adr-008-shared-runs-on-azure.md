# ADR 008: Shared runs on the free plan of Azure Static Web Apps

- **Status:** Superseded by [ADR 017](adr-017-cloud-api-without-shared-runs.md), except the hosting on Azure. What a shared run contains was changed by
  [ADR 012](adr-012-runner-chooses-what-is-shared.md)
- **Decision date:** 2026-12-25
- **Record date:** 2026-12-25

## Context

[ADR 003](adr-003-phone-first-storage.md) describes shared run pages as step 4 of the online
features. The owner wants to build them now, before the cloud backup, and made different
choices on several points. The hosting plan, the address and the way to deploy were still
open. This is the first feature for which Draf stores something about runners online.

Two Azure products have similar names. The static website of Azure Storage serves files only
and needs a CDN for HTTPS on an own domain. Azure Static Web Apps includes an API on Azure
Functions and HTTPS on an own domain, also on its free plan.

## Decision

### Changes to ADR 003

| Subject | ADR 003 | Now |
|---|---|---|
| Order | Shared runs after the cloud backup | Shared runs first |
| Trimming | Always | On by default; the runner can turn it off for each run |
| Statistics | Of the visible part only | Of the whole run |
| Lifetime | 1, 7 or 30 days | Always 7 days |
| Language of the page | Dutch | English first, with a complete Dutch translation, like the rest of Draf |

The rest of "Shared runs" in ADR 003 stays. In particular: the run is encrypted on the phone,
the key is only in the part of the link after `#`, the page leaves out the name, date, time and
device, and the phone that shared a run can remove it early without an account.

### Hosting

- **Azure Static Web Apps, free plan,** serves the page at `https://share.draf.run/`. Its
  built-in ("managed") Azure Functions provide the API, in .NET 10.
- **One storage account in West Europe** holds the encrypted runs in Blob Storage. Upload
  counters are small blobs too, so this feature does not use Table Storage.
- **Expiry:** the API refuses a run exactly 7 days after the upload. A lifecycle rule of Blob
  Storage deletes the file later, because managed functions cannot run on a timer. This
  replaces the daily clean-up function for shared runs.
- **Limits:** 5 MB per run, 20 uploads per hour from one IP address and 200 per day in total,
  and a switch that stops new uploads. IP addresses are stored only as a keyed hash.

### Setup and publishing

- A Bicep template in this repository describes the Azure environment. The owner runs it.
- GitHub Actions publishes the page and the API after a merge to `main`. The owner stores the
  deployment token as a GitHub Actions secret.

## Alternatives

- **Static website of Azure Storage with a separate Functions app:** timers and access without
  a storage key are possible, but it needs a CDN for HTTPS on `share.draf.run` and has more
  parts to set up.
- **Standard plan of Static Web Apps:** offers a service agreement and managed identity, for a
  fixed monthly price. Switching later does not change any link.
- **Statistics of the visible part only:** hides how much was cut, but shows a runner another
  distance than they ran. The owner prefers the full figures.
- **Links that nobody can remove:** simpler, but a run shared by mistake would stay online for
  7 days.
- **Accounts:** not needed to remove a link, and Draf promises to have none.

## Consequences

- The visible route is shorter than the distance on the page. A viewer who measures it can
  estimate how much was cut, and so how far the real start and finish are. The coordinates of
  the cut parts never leave the phone. The owner accepts this risk.
- A runner who turns trimming off can show where they live to anyone with the link.
- After 7 days a run cannot be opened, but its encrypted file can exist for up to a few days
  more.
- If the phone is lost or Draf is uninstalled, a link stays online until it expires.
- Managed functions cannot use managed identity, so the storage key is an application setting.
  Someone with that key can delete or fill the storage, but cannot read runs.
- The page can change what it does with the key in the link. Runners must trust that the
  published page is honest, as ADR 003 already says.
- The free plan has no service agreement. Above 100 GB of traffic a month the page stops
  working until the next month.
- Anyone can use up the daily limit and so stop sharing for that day.
- Merging a change to the page or the API also publishes it.
- Budget alerts warn the owner but do not stop spending.

## Supersession

This ADR replaces the points in the table above in ADR 003, and its daily
clean-up function as far as shared runs are concerned. Cloud backup, statistics and the
dashboard do not change.

## Sources

- The owner's answers in the interview of 2026-12-25.
- [APIs in Static Web Apps](https://learn.microsoft.com/en-us/azure/static-web-apps/apis-functions),
  for HTTP triggers only and no managed identity.
- [Languages and runtimes](https://learn.microsoft.com/en-us/azure/static-web-apps/languages-runtimes),
  which lists .NET 10. The page above does not list it yet.
- [Plans](https://learn.microsoft.com/en-us/azure/static-web-apps/plans) and
  [quotas](https://learn.microsoft.com/en-us/azure/static-web-apps/quotas) of Static Web Apps.
- [Static website in Azure Storage](https://learn.microsoft.com/en-us/azure/storage/blobs/storage-blob-static-website),
  for the missing API and HTTPS.
- [Lifecycle rules of Blob Storage](https://learn.microsoft.com/en-us/azure/storage/blobs/lifecycle-management-overview).
