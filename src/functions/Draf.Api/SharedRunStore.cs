using System.Globalization;
using System.Net;
using System.Security.Cryptography;
using System.Text;
using Azure;
using Azure.Storage.Blobs;
using Azure.Storage.Blobs.Models;

namespace Draf.Api;

public enum UploadStatus { Created, Exists, TooMany, Off }

public readonly record struct UploadResult(UploadStatus Status, DateTimeOffset ExpiresAt = default);

public enum RemoveStatus { Removed, Missing, WrongCode }

/// <summary>
/// Keeps encrypted runs for seven days. It cannot read them: the key is only in the link.
/// Lifecycle rules of the storage account delete old files. See .docs/adr/adr-008-shared-runs-on-azure.md.
/// </summary>
public sealed class SharedRunStore(BlobServiceClient client, SharingOptions options, TimeProvider time)
{
    public static readonly TimeSpan Lifetime = TimeSpan.FromDays(7);

    private const string ExpiresKey = "expires";
    private const string CodeKey = "code";

    private readonly BlobContainerClient runs = client.GetBlobContainerClient("runs");
    private readonly Counters counters = new(client, options.Storage);

    public async Task CreateContainersAsync()
    {
        await runs.CreateIfNotExistsAsync();
        await counters.CreateContainerAsync();
    }

    public async Task<UploadResult> UploadAsync(string id, string deleteCode, BinaryData content, IPAddress? address)
    {
        if (!options.Enabled) return new(UploadStatus.Off);
        var now = time.GetUtcNow();
        // The address first, so that one sender who is over the limit does not use up the day of everyone else.
        var hour = Text(now, "yyyyMMddHH");
        if (!await counters.CountAsync($"address/{hour}/{counters.HashAddress(address, hour)}", options.MaxPerHourPerAddress)
            || !await counters.CountAsync($"day/{Text(now, "yyyyMMdd")}", options.MaxPerDay))
        {
            return new(UploadStatus.TooMany);
        }
        // Whole milliseconds, as stored.
        var expiresAt = DateTimeOffset.FromUnixTimeMilliseconds((now + Lifetime).ToUnixTimeMilliseconds());
        try
        {
            await runs.GetBlobClient(id).UploadAsync(content, new BlobUploadOptions
            {
                Metadata = new Dictionary<string, string>
                {
                    [ExpiresKey] = expiresAt.ToUnixTimeMilliseconds().ToString(CultureInfo.InvariantCulture),
                    [CodeKey] = Hash(deleteCode),
                },
                Conditions = new BlobRequestConditions { IfNoneMatch = ETag.All },
            });
        }
        catch (RequestFailedException error) when (error.Status is 409 or 412)
        {
            return new(UploadStatus.Exists);
        }
        return new(UploadStatus.Created, expiresAt);
    }

    /// <summary>Null when the run does not exist or has expired, also when its file is still there.</summary>
    public async Task<BinaryData?> ReadAsync(string id)
    {
        try
        {
            var blob = (await runs.GetBlobClient(id).DownloadContentAsync()).Value;
            return IsExpired(blob.Details.Metadata) ? null : blob.Content;
        }
        catch (RequestFailedException error) when (error.Status == 404)
        {
            return null;
        }
    }

    public async Task<RemoveStatus> RemoveAsync(string id, string deleteCode)
    {
        var blob = runs.GetBlobClient(id);
        try
        {
            var metadata = (await blob.GetPropertiesAsync()).Value.Metadata;
            var expected = Encoding.UTF8.GetBytes(metadata.TryGetValue(CodeKey, out var hash) ? hash : "");
            if (!CryptographicOperations.FixedTimeEquals(expected, Encoding.UTF8.GetBytes(Hash(deleteCode))))
            {
                return RemoveStatus.WrongCode;
            }
            await blob.DeleteAsync();
            return RemoveStatus.Removed;
        }
        catch (RequestFailedException error) when (error.Status == 404)
        {
            return RemoveStatus.Missing;
        }
    }

    private bool IsExpired(IDictionary<string, string> metadata) =>
        !metadata.TryGetValue(ExpiresKey, out var text)
        || !long.TryParse(text, CultureInfo.InvariantCulture, out var expires)
        || time.GetUtcNow().ToUnixTimeMilliseconds() >= expires;

    private static string Hash(string code) => Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(code)));

    private static string Text(DateTimeOffset at, string format) =>
        at.UtcDateTime.ToString(format, CultureInfo.InvariantCulture);
}
