using System.Net;
using System.Text.Json;
using Microsoft.Azure.Functions.Worker.Http;

namespace Draf.Api;

/// <summary>Turns an answer into a response, for all functions.</summary>
public sealed class Responder(BackupApi backups)
{
    public static string? Header(HttpRequestData request, string name) =>
        request.Headers.TryGetValues(name, out var values) ? string.Join(',', values) : null;

    public async Task<HttpResponseData> RespondAsync(HttpRequestData request, Answer answer)
    {
        // Before the response: Azure may stop the function after that. Usually this does nothing.
        await backups.CleanUpAsync();
        var response = request.CreateResponse(answer.Status);
        // A deleted run must not live on in a cache.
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
            await response.WriteStringAsync(JsonSerializer.Serialize(answer.Json ?? new { error = answer.Error }));
        }
        return response;
    }
}
