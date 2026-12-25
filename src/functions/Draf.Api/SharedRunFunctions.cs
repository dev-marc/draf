using System.Net;
using System.Text.Json;
using Microsoft.Azure.Functions.Worker;
using Microsoft.Azure.Functions.Worker.Http;

namespace Draf.Api;

/// <summary>PUT, GET and DELETE /api/runs/{id}. Everyone may call them: the id and the delete code are the only keys.</summary>
public sealed class SharedRunFunctions(SharedRunApi api)
{
    private const string Route = "runs/{id}";
    private const string DeleteCodeHeader = "X-Draf-Delete-Code";

    [Function("UploadRun")]
    public async Task<HttpResponseData> Upload(
        [HttpTrigger(AuthorizationLevel.Anonymous, "put", Route = Route)] HttpRequestData request, string id) =>
        await RespondAsync(request, await api.UploadAsync(
            id, Header(request, DeleteCodeHeader), request.Body, Header(request, "X-Forwarded-For")));

    [Function("GetRun")]
    public async Task<HttpResponseData> Get(
        [HttpTrigger(AuthorizationLevel.Anonymous, "get", Route = Route)] HttpRequestData request, string id) =>
        await RespondAsync(request, await api.GetAsync(id));

    [Function("RemoveRun")]
    public async Task<HttpResponseData> Remove(
        [HttpTrigger(AuthorizationLevel.Anonymous, "delete", Route = Route)] HttpRequestData request, string id) =>
        await RespondAsync(request, await api.RemoveAsync(id, Header(request, DeleteCodeHeader)));

    private static string? Header(HttpRequestData request, string name) =>
        request.Headers.TryGetValues(name, out var values) ? string.Join(',', values) : null;

    private static async Task<HttpResponseData> RespondAsync(HttpRequestData request, Answer answer)
    {
        var response = request.CreateResponse(answer.Status);
        // A removed run must not live on in a cache.
        response.Headers.Add("Cache-Control", "no-store");
        response.Headers.Add("X-Content-Type-Options", "nosniff");
        if (answer.Content is not null)
        {
            response.Headers.Add("Content-Type", "text/plain; charset=utf-8");
            await response.WriteBytesAsync(answer.Content.ToArray());
        }
        else if (answer.Status != HttpStatusCode.NoContent)
        {
            response.Headers.Add("Content-Type", "application/json");
            object body = answer.Error is null
                ? new { expiresAt = answer.ExpiresAt!.Value.ToUnixTimeMilliseconds() }
                : new { error = answer.Error };
            await response.WriteStringAsync(JsonSerializer.Serialize(body));
        }
        return response;
    }
}
