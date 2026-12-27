using Microsoft.Azure.Functions.Worker;
using Microsoft.Azure.Functions.Worker.Http;

namespace Draf.Api;

/// <summary>PUT, GET and DELETE /api/runs/{id}. Everyone may call them: the id and the delete code are the only keys.</summary>
public sealed class SharedRunFunctions(SharedRunApi api, Responder responder)
{
    private const string Route = "runs/{id}";
    private const string DeleteCodeHeader = "X-Draf-Delete-Code";

    [Function("UploadRun")]
    public async Task<HttpResponseData> Upload(
        [HttpTrigger(AuthorizationLevel.Anonymous, "put", Route = Route)] HttpRequestData request, string id) =>
        await responder.RespondAsync(request, await api.UploadAsync(
            id, Responder.Header(request, DeleteCodeHeader), request.Body, Responder.Header(request, "X-Forwarded-For")));

    [Function("GetRun")]
    public async Task<HttpResponseData> Get(
        [HttpTrigger(AuthorizationLevel.Anonymous, "get", Route = Route)] HttpRequestData request, string id) =>
        await responder.RespondAsync(request, await api.GetAsync(id));

    [Function("RemoveRun")]
    public async Task<HttpResponseData> Remove(
        [HttpTrigger(AuthorizationLevel.Anonymous, "delete", Route = Route)] HttpRequestData request, string id) =>
        await responder.RespondAsync(request, await api.RemoveAsync(id, Responder.Header(request, DeleteCodeHeader)));
}
