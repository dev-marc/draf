using System.Net;
using System.Text.RegularExpressions;

namespace Draf.Api;

/// <summary>The rules of the cloud backup, apart from Azure Functions so that they can be tested.</summary>
public sealed partial class BackupApi(BackupStore? store, int trustedProxies = 0)
{
    public const int MaxBytes = 5 * 1024 * 1024;

    /// <summary>16 bytes in base64url: a backup or a file. The app derives them from the password.</summary>
    [GeneratedRegex(@"\A[A-Za-z0-9_-]{22}\z")]
    private static partial Regex Name();

    /// <summary>32 bytes in base64url.</summary>
    [GeneratedRegex(@"\A[A-Za-z0-9_-]{43}\z")]
    private static partial Regex AccessKey();

    public Task<Answer> CreateAsync(string id, string? key, string? forwardedFor) =>
        WhenValid(id, key, store => store.CreateAsync(id, key!, SenderOf(forwardedFor, trustedProxies)));

    public Task<Answer> OpenAsync(string id, string? key) => WhenValid(id, key, store => store.OpenAsync(id, key!));

    public Task<Answer> CloseAsync(string id, string? key) => WhenValid(id, key, store => store.CloseAsync(id, key!));

    public async Task<Answer> AddAsync(string id, string? key, string name, Stream body)
    {
        if (store is null) return Unavailable;
        if (!Name().IsMatch(name)) return Invalid;
        var content = await Body.ReadAsync(body, MaxBytes);
        if (content is null) return new(HttpStatusCode.RequestEntityTooLarge, "too_large");
        if (content.ToMemory().IsEmpty) return Invalid;
        return await WhenValid(id, key, store => store.AddAsync(id, key!, name, content));
    }

    public async Task<Answer> ReadAsync(string id, string? key, string name)
    {
        if (!Name().IsMatch(name)) return Invalid;
        var answer = await WhenValid(id, key, store => store.ReadAsync(id, key!, name));
        return answer is { Status: HttpStatusCode.NoContent } ? new(HttpStatusCode.NotFound, "no_file") : answer;
    }

    public async Task<Answer> RemoveAsync(string id, string? key, string name) =>
        Name().IsMatch(name) ? await WhenValid(id, key, store => store.RemoveAsync(id, key!, name)) : Invalid;

    /// <summary>Part of any request to the API, because functions on this plan cannot run on a timer. Never throws.</summary>
    public async Task CleanUpAsync()
    {
        try
        {
            if (store is not null) await store.CleanUpAsync();
        }
        catch (Exception)
        {
            // A later request tries again.
        }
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

    private static readonly Answer Unavailable = new(HttpStatusCode.ServiceUnavailable, "unavailable");
    private static readonly Answer Invalid = new(HttpStatusCode.BadRequest, "invalid");

    private async Task<Answer> WhenValid(string id, string? key, Func<BackupStore, Task<BackupResult>> action)
    {
        if (store is null) return Unavailable;
        if (!Name().IsMatch(id) || !AccessKey().IsMatch(key ?? "")) return Invalid;
        var result = await action(store);
        return result.Status switch
        {
            BackupStatus.Ok when result.Files is not null => new(HttpStatusCode.OK, Json: new { files = result.Files }),
            BackupStatus.Ok when result.Content is not null => new(HttpStatusCode.OK, Content: result.Content),
            BackupStatus.Ok => new(HttpStatusCode.NoContent),
            BackupStatus.Missing => new(HttpStatusCode.NotFound, "not_found"),
            BackupStatus.WrongKey => new(HttpStatusCode.Forbidden, "wrong_key"),
            BackupStatus.Closed => new(HttpStatusCode.Gone, "closed"),
            BackupStatus.Exists => new(HttpStatusCode.Conflict, "exists"),
            BackupStatus.TooMany => new(HttpStatusCode.TooManyRequests, "too_many"),
            BackupStatus.Full => new(HttpStatusCode.RequestEntityTooLarge, "full"),
            _ => new(HttpStatusCode.ServiceUnavailable, "off"),
        };
    }
}
