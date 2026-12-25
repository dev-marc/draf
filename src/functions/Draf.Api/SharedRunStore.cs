using System.Globalization;
using System.Net;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Text;
using Azure;
using Azure.Storage.Blobs;
using Azure.Storage.Blobs.Models;
using Azure.Storage.Blobs.Specialized;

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
    private readonly BlobContainerClient counters = client.GetBlobContainerClient("counters");
    /// <summary>Only the API can link an address to its counter.</summary>
    private readonly byte[] addressKey = SHA256.HashData(Encoding.UTF8.GetBytes($"address:{options.Storage}"));

    public async Task CreateContainersAsync()
    {
        await runs.CreateIfNotExistsAsync();
        await counters.CreateIfNotExistsAsync();
    }

    public async Task<UploadResult> UploadAsync(string id, string deleteCode, BinaryData content, IPAddress? address)
    {
        if (!options.Enabled) return new(UploadStatus.Off);
        var now = time.GetUtcNow();
        // The address first, so that one sender who is over the limit does not use up the day of everyone else.
        if (!await CountAsync(AddressCounter(address, now), options.MaxPerHourPerAddress)
            || !await CountAsync($"day/{Text(now, "yyyyMMdd")}", options.MaxPerDay))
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

    /// <summary>Adds one byte to a small file. Storage itself refuses it above the limit, also for requests at the same time.</summary>
    private async Task<bool> CountAsync(string name, int limit)
    {
        if (limit <= 0) return false;
        var blob = counters.GetAppendBlobClient(name);
        await blob.CreateIfNotExistsAsync();
        try
        {
            using var one = new MemoryStream([1]);
            await blob.AppendBlockAsync(one, new AppendBlobAppendBlockOptions
            {
                Conditions = new AppendBlobRequestConditions { IfMaxSizeLessThanOrEqual = limit },
            });
            return true;
        }
        catch (RequestFailedException error) when (error.Status == 412)
        {
            return false;
        }
    }

    /// <summary>The name differs every hour, so that the counters do not show how often someone shares.</summary>
    private string AddressCounter(IPAddress? address, DateTimeOffset now)
    {
        var hour = Text(now, "yyyyMMddHH");
        var hash = HMACSHA256.HashData(addressKey, Encoding.UTF8.GetBytes($"{hour}|{Network(address)}"));
        return $"address/{hour}/{Convert.ToHexStringLower(hash)}";
    }

    /// <summary>With IPv6, one connection usually has all addresses that start with the same 64 bits.</summary>
    private static string Network(IPAddress? address)
    {
        if (address is null) return "unknown";
        if (address.IsIPv4MappedToIPv6) address = address.MapToIPv4();
        return address.AddressFamily == AddressFamily.InterNetworkV6
            ? Convert.ToHexString(address.GetAddressBytes().AsSpan(0, 8))
            : address.ToString();
    }

    private static string Hash(string code) => Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(code)));

    private static string Text(DateTimeOffset at, string format) =>
        at.UtcDateTime.ToString(format, CultureInfo.InvariantCulture);
}
