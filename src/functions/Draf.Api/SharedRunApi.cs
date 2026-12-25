using System.Net;
using System.Text.RegularExpressions;

namespace Draf.Api;

/// <summary>What to answer. Errors are codes: the app and the page have the texts.</summary>
public sealed record Answer(HttpStatusCode Status, string? Error = null, BinaryData? Content = null, DateTimeOffset? ExpiresAt = null);

/// <summary>The rules of the API, apart from Azure Functions so that they can be tested.</summary>
public sealed partial class SharedRunApi(SharedRunStore? store, int trustedProxies = 0)
{
    public const int MaxBytes = 5 * 1024 * 1024;

    private static readonly Answer Unavailable = new(HttpStatusCode.ServiceUnavailable, "unavailable");
    private static readonly Answer NotFound = new(HttpStatusCode.NotFound, "not_found");

    /// <summary>16 random bytes in base64url.</summary>
    [GeneratedRegex(@"\A[A-Za-z0-9_-]{22}\z")]
    private static partial Regex Id();

    /// <summary>32 random bytes in base64url.</summary>
    [GeneratedRegex(@"\A[A-Za-z0-9_-]{43}\z")]
    private static partial Regex DeleteCode();

    public async Task<Answer> UploadAsync(string id, string? deleteCode, Stream body, string? forwardedFor)
    {
        if (store is null) return Unavailable;
        if (!Id().IsMatch(id) || !DeleteCode().IsMatch(deleteCode ?? "")) return Invalid();
        var content = await ReadAsync(body);
        if (content is null) return new(HttpStatusCode.RequestEntityTooLarge, "too_large");
        if (content.ToMemory().IsEmpty) return Invalid();

        var result = await store.UploadAsync(id, deleteCode!, content, SenderOf(forwardedFor, trustedProxies));
        return result.Status switch
        {
            UploadStatus.Created => new(HttpStatusCode.Created, ExpiresAt: result.ExpiresAt),
            UploadStatus.Exists => new(HttpStatusCode.Conflict, "exists"),
            UploadStatus.TooMany => new(HttpStatusCode.TooManyRequests, "too_many"),
            _ => new(HttpStatusCode.ServiceUnavailable, "off"),
        };
    }

    public async Task<Answer> GetAsync(string id)
    {
        if (store is null) return Unavailable;
        var content = Id().IsMatch(id) ? await store.ReadAsync(id) : null;
        return content is null ? NotFound : new(HttpStatusCode.OK, Content: content);
    }

    public async Task<Answer> RemoveAsync(string id, string? deleteCode)
    {
        if (store is null) return Unavailable;
        if (!Id().IsMatch(id)) return NotFound;
        if (!DeleteCode().IsMatch(deleteCode ?? "")) return Invalid();
        return await store.RemoveAsync(id, deleteCode!) switch
        {
            RemoveStatus.Removed => new(HttpStatusCode.NoContent),
            RemoveStatus.Missing => NotFound,
            _ => new(HttpStatusCode.Forbidden, "wrong_code"),
        };
    }

    /// <summary>
    /// The address from X-Forwarded-For. Each server adds the address it got the request from at the end, and the
    /// sender can put anything before that. So count from the end, past the addresses that Azure adds itself.
    /// </summary>
    public static IPAddress? SenderOf(string? forwardedFor, int trustedProxies)
    {
        var parts = (forwardedFor ?? "").Split(',', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries);
        var index = parts.Length - 1 - trustedProxies;
        // An IPEndPoint also accepts an address without a port, and [::1]:80.
        return index >= 0 && IPEndPoint.TryParse(parts[index], out var sender) ? sender.Address : null;
    }

    private static Answer Invalid() => new(HttpStatusCode.BadRequest, "invalid");

    /// <summary>Null when it is too large. Stops reading then.</summary>
    private static async Task<BinaryData?> ReadAsync(Stream body)
    {
        using var content = new MemoryStream();
        var buffer = new byte[81920];
        int count;
        while ((count = await body.ReadAsync(buffer)) > 0)
        {
            if (content.Length + count > MaxBytes) return null;
            content.Write(buffer, 0, count);
        }
        return new BinaryData(content.ToArray());
    }
}
