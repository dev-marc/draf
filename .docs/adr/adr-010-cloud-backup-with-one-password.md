# ADR 010: Cloud backup with one password, cleaned up by the API

- **Status:** Accepted, the address and the shared runs next to it changed by [ADR 017](adr-017-cloud-api-without-shared-runs.md)
- **Decision date:** 2026-12-27
- **Record date:** 2026-12-27

## Context

[ADR 003](adr-003-phone-first-storage.md) describes an optional, encrypted cloud backup. It is step 3 of the online
features and is not built yet. Since then:

- [ADR 008](adr-008-shared-runs-on-azure.md) put shared runs on the free plan of Azure Static Web Apps. The
  functions on that plan only react to HTTP requests, so the daily clean-up function of ADR 003 cannot run there.
- [ADR 009](adr-009-optional-backup-password.md) made local backups exports with an optional password, and
  says that an online backup is always encrypted.

ADR 003 also gives the runner two secrets: a token to find the backup and a passphrase to read it. Losing either
one means losing the backup.

## Decision

### Changes to ADR 003

| Subject | ADR 003 | Now |
|---|---|---|
| Secrets | A personal token and a passphrase | One backup password |
| Password | The same as for local backups | Always a new one, separate from the export password |
| Clean-up | A daily function | The backup API, at most once a day, during any request to the API |
| Inactive backups | Deleted after 12 months without contact | Deleted after *about* 12 months without contact |

The rest of "Backups" in ADR 003 stays. In particular: each finished run is encrypted on the phone and uploaded as its
own file, turning backup on also uploads existing runs, and a restore only adds missing runs.

### Password and encryption

- The phone creates the password from 125 random bits, in the same form as the export password. It shows the password
  once and keeps it in Android's protected storage.
- The phone derives separate values from it, each in one direction only: the ID of the backup, the access key, the
  encryption key and the key for file names. The server gets only the ID, the access key and the file names, and stores
  the access key as a hash. None of these reveal the password or the encryption key.
- Each run is encrypted with AES-256-GCM and a new nonce. The encryption also covers which file it is, so files cannot be
  swapped without the phone noticing.
- A phone that restores a backup continues with it, under the same password.
- With a new password, all runs are first uploaded again. Only then is the old backup deleted.

### Storage and API

- The API is part of the existing one on `share.draf.run`. The files go to the existing storage account, in a new
  private container, with one folder per backup.
- Each folder has a "last contact" date, which the app renews at most once a day when it is opened.
- When a backup is turned off or replaced, its files are deleted at once. A marker without run data stays for about 12
  months, so that another phone with the same password stops instead of uploading everything again.

### Clean-up

- At most once a day, a request to the API also deletes backups without contact for 12 months. Any request can start it,
  including opening a shared run. It does a limited amount of work per request and continues with a later one.
- A clean-up that fails never makes the request itself fail.
- If a backup was deleted this way and the runner returns, the phone still has the runs and uploads them again.

### Limits

5 MB per run and 1 GB per backup, as in ADR 003. New backups and uploads are also limited per day, and a separate switch
stops new uploads without affecting shared runs. Restoring and deleting always keep working. The intent has
the starting values.

## Alternatives

- **A lifecycle rule of Blob Storage,** as for shared runs: it looks at the age of each file, so it would also delete
  the older runs of active runners. Every contact would have to renew every file.
- **A separate Functions app with a timer:** cleans up every day, also without visitors, and its own identity could
  replace the storage key. It is one more thing to set up and publish. The owner chose the easiest to manage for now;
  switching later changes nothing in the app or the stored files.
- **A token and a passphrase:** the runner could replace the passphrase without a new ID, but would have to keep two
  secrets.
- **The same password as exports:** one password fewer to keep, but replacing it for one would affect the other.

## Consequences

- We cannot read any run. We can see IP addresses during requests, and the number, size and upload time of files. The
  size says roughly how long a run is, and the time roughly when it ended.
- Whoever has the password can read, add to and delete the backup. It cannot be recovered: without the password and the
  phone, the backup is lost.
- On days when nobody uses the API, nothing is deleted. Texts must therefore say "after about a year".
- Two phones can use one backup, but there is no sync. A run deleted on one phone goes from the backup but stays on the
  other phone.
- Without accounts, one person can create several backups. The limits and the switch keep the costs in check, and
  the budget alert only warns.
- Deleted files are really gone, because the storage account keeps no old versions. A mistake in the clean-up would
  delete backups for good, so its tests must cover active backups too. The phones still have their runs.
- The storage key is an application setting, as ADR 008 already accepts. Someone with that key can delete backups, but
  cannot read them.

## Supersession

This ADR replaces the points in the table above in ADR 003, and its clean-up function for cloud backups.
Statistics keep the personal token of ADR 003 until a later ADR decides otherwise.

## Sources

- The owner's answers in the interview of 2026-12-27.
- [APIs in Static Web Apps](https://learn.microsoft.com/en-us/azure/static-web-apps/apis-functions), for HTTP triggers only.
- [Lifecycle rules of Blob Storage](https://learn.microsoft.com/en-us/azure/storage/blobs/lifecycle-management-overview).
- [Flex Consumption plan](https://learn.microsoft.com/en-us/azure/azure-functions/flex-consumption-plan) and
  [prices of Azure Functions](https://azure.microsoft.com/en-us/pricing/details/functions/), for the alternative with a timer.
