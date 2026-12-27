# API for shared runs and the cloud backup

Keeps encrypted runs in Azure Blob Storage: shared runs for 7 days, and cloud backups until about a year
after the last contact. It runs in the free plan of Azure Static Web Apps; see
[ADR 008](../../.docs/adr/adr-008-shared-runs-on-azure.md),
[ADR 010](../../.docs/adr/adr-010-cloud-backup-with-one-password.md) and the
[Azure guide](../../infra/README.md).

## Shared runs

| Request | Answer |
|---|---|
| `PUT /api/runs/{id}` | `201` with `expiresAt`. `400` invalid, `409` exists, `413` above 5 MB, `429` a limit, `503` switched off |
| `GET /api/runs/{id}` | `200` with the encrypted text, or `404` when it expired, was removed or never existed |
| `DELETE /api/runs/{id}` | `204`. `403` wrong code, `404` not found |

The app chooses the id and a delete code. It sends the code in the header `X-Draf-Delete-Code` with `PUT`
and `DELETE`; the server keeps only its hash. The key of the run never reaches the server.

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
dotnet test Draf.slnx
```
