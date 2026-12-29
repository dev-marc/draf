# Cloud API

Keeps encrypted cloud backups in Azure Blob Storage until about a year after the last contact. It is on `cloud.draf.run`, in the free
plan of Azure Static Web Apps; see [ADR 010](../../.docs/adr/adr-010-cloud-backup-with-one-password.md),
[ADR 017](../../.docs/adr/adr-017-cloud-api-without-shared-runs.md) and the [Azure guide](../../infra/README.md).
[`src/cloud/`](../cloud/) has the security headers, and a page that leads visitors to `draf.run`.

## Encrypted cloud backup

The app derives the id, the access key and the names of the files from the backup password. It sends the
access key in the header `X-Draf-Access-Key`; the server keeps only its hash.

| Request | Answer when it works |
|---|---|
| `PUT /api/backups/{id}` | `204`. Makes the backup, or does nothing if it exists |
| `GET /api/backups/{id}` | `200` with `files`, the names. This is the only request that counts as contact |
| `DELETE /api/backups/{id}` | `204`. Deletes all files, and keeps a marker without run data for a year |
| `PUT /api/backups/{id}/files/{name}` | `204` |
| `GET /api/backups/{id}/files/{name}` | `200` with the encrypted text, or `404` with `no_file` |
| `DELETE /api/backups/{id}/files/{name}` | `204`, also if the file does not exist |

| Error | Meaning |
|---|---|
| `400 invalid` | Not a request the app makes |
| `403 wrong_key` | |
| `404 not_found` | The backup never existed, or was not used for a year |
| `409 exists` | The file is already there. It was not changed |
| `410 closed` | Turned off or replaced on a phone |
| `413 too_large` or `full` | The file is above 5 MB, or the backup would be above 1 GB |
| `429 too_many` | A limit. Try again later |
| `503 off` or `unavailable` | The switch is off, or the Azure template was not run yet |

Every request to this API can start the clean-up of old backups, at most once a day. It takes at most
about 5 seconds and then leaves the rest for a later request.

## Tests

They need Azurite, the storage emulator:

```sh
docker run --rm -p 127.0.0.1:10000:10000 mcr.microsoft.com/azure-storage/azurite:3.38.0 azurite-blob --blobHost 0.0.0.0 --skipApiVersionCheck
dotnet run --project Draf.Api.Tests
```

To try the whole API on this computer, from the repository root:

```sh
docker compose --profile cloud up --build cloud-api cloud-storage
node scripts/check-cloud.mjs http://127.0.0.1:5174
```

It makes, fills, restores and deletes a backup. The app always uses `cloud.draf.run`, so it cannot back up to this local copy.

## Workflows

`build-cloud-api.yml` tests and builds the API, `integration-test-cloud-api.yml` tries it before a version is merged, and `publish-cloud-api.yml`
publishes it after the merge. Only `integration-test-cloud-api.yml` writes a backup, and only to simulated storage.
