# API for shared runs

Keeps encrypted runs for 7 days, in Azure Blob Storage. It runs in the free plan of Azure Static Web
Apps; see [ADR 008](../../.docs/adr/adr-008-shared-runs-on-azure.md) and the
[Azure guide](../../infra/README.md).

| Request | Answer |
|---|---|
| `PUT /api/runs/{id}` | `201` with `expiresAt`. `400` invalid, `409` exists, `413` above 5 MB, `429` a limit, `503` switched off |
| `GET /api/runs/{id}` | `200` with the encrypted text, or `404` when it expired, was removed or never existed |
| `DELETE /api/runs/{id}` | `204`. `403` wrong code, `404` not found |

The app chooses the id and a delete code. It sends the code in the header `X-Draf-Delete-Code` with `PUT`
and `DELETE`; the server keeps only its hash. The key of the run never reaches the server.

## Tests

They need Azurite, the storage emulator:

```sh
docker run --rm -p 127.0.0.1:10000:10000 mcr.microsoft.com/azure-storage/azurite:3.38.0 azurite-blob --blobHost 0.0.0.0 --skipApiVersionCheck
dotnet test Draf.slnx
```
