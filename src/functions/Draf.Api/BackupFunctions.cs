using Microsoft.Azure.Functions.Worker;
using Microsoft.Azure.Functions.Worker.Http;

namespace Draf.Api;

/// <summary>/api/backups/{id} and the files in it. Everyone may call them: the access key is the only key.</summary>
public sealed class BackupFunctions(BackupApi api, Responder responder)
{
    private const string Backup = "backups/{id}";
    private const string File = "backups/{id}/files/{name}";

    [Function("CreateBackup")]
    public async Task<HttpResponseData> Create(
        [HttpTrigger(AuthorizationLevel.Anonymous, "put", Route = Backup)] HttpRequestData request, string id) =>
        await responder.RespondAsync(request, await api.CreateAsync(id, Key(request), Responder.Header(request, "X-Forwarded-For")));

    [Function("OpenBackup")]
    public async Task<HttpResponseData> Open(
        [HttpTrigger(AuthorizationLevel.Anonymous, "get", Route = Backup)] HttpRequestData request, string id) =>
        await responder.RespondAsync(request, await api.OpenAsync(id, Key(request)));

    [Function("CloseBackup")]
    public async Task<HttpResponseData> Close(
        [HttpTrigger(AuthorizationLevel.Anonymous, "delete", Route = Backup)] HttpRequestData request, string id) =>
        await responder.RespondAsync(request, await api.CloseAsync(id, Key(request)));

    [Function("AddBackupFile")]
    public async Task<HttpResponseData> Add(
        [HttpTrigger(AuthorizationLevel.Anonymous, "put", Route = File)] HttpRequestData request, string id, string name) =>
        await responder.RespondAsync(request, await api.AddAsync(id, Key(request), name, request.Body));

    [Function("ReadBackupFile")]
    public async Task<HttpResponseData> Read(
        [HttpTrigger(AuthorizationLevel.Anonymous, "get", Route = File)] HttpRequestData request, string id, string name) =>
        await responder.RespondAsync(request, await api.ReadAsync(id, Key(request), name));

    [Function("RemoveBackupFile")]
    public async Task<HttpResponseData> Remove(
        [HttpTrigger(AuthorizationLevel.Anonymous, "delete", Route = File)] HttpRequestData request, string id, string name) =>
        await responder.RespondAsync(request, await api.RemoveAsync(id, Key(request), name));

    private static string? Key(HttpRequestData request) => Responder.Header(request, "X-Draf-Access-Key");
}
