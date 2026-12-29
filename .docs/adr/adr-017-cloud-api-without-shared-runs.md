# ADR 017: A Cloud API for backups only, without shared links

- **Status:** Accepted
- **Decision date:** 2026-12-29
- **Record date:** 2026-12-29

## Context

[ADR 008](adr-008-shared-runs-on-azure.md) lets runners share a run with a link to `share.draf.run`. The same site and API also serve the encrypted
cloud backup of [ADR 010](adr-010-cloud-backup-with-one-password.md). The owner wants Draf to be more focused on privacy, and an image
that the phone makes is enough for sharing.

## Decision

- **Links are removed** from the app, the API, the Project Website and the texts. Existing links stop working. Sharing an image stays.
- **The Cloud API** is what remains: the API for the cloud backup, at `https://cloud.draf.run`. It has no page and forwards visitors to `https://draf.run`.
- **`share.draf.run` ends with version 1.4.0.** Older versions of the app then have no cloud backup until they are updated.
- **Hosting does not change:** the free plan of Azure Static Web Apps, with the same storage account. Existing backups stay where they are.
- **The app deletes** what it stored about links. Shared activities that are still online are deleted by the rule of the storage
  account, about 7 days after they were shared.

## Alternatives

- **Keeping `share.draf.run` for a while:** older versions would keep their backup. The owner prefers a clean end while there are few users.
- **Keeping links as an option:** no loss for people who use them, but Draf would keep storing activities for others to open.

## Consequences

- Nothing that someone shares passes the server of Draf.
- Someone who installed the APK by hand and does not update has no cloud backup. The activities stay on the phone.
- A link that was shared before 1.4.0 can no longer be removed from the app. It cannot be opened either.
- A shared image cannot be taken back.
- An address that is no longer used must be removed from the DNS first, or someone else could take it over.

## Supersession

This ADR replaces the shared runs in [ADR 003](adr-003-phone-first-storage.md) and ADR 008. From ADR 008, the hosting on Azure stays valid. In
[ADR 012](adr-012-runner-chooses-what-is-shared.md), [ADR 013](adr-013-type-of-activity-is-always-shared.md) and
[ADR 014](adr-014-description-is-shared-by-choice.md), what they say about links lapses; what they say about the image stays valid.

## Sources

- The owner's answers in the interview of 2026-12-29.
