using System.Net;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Text;
using Azure;
using Azure.Storage.Blobs;
using Azure.Storage.Blobs.Models;
using Azure.Storage.Blobs.Specialized;

namespace Draf.Api;

/// <summary>Counts for the limits, in small files. A lifecycle rule deletes them after about a day.</summary>
public sealed class Counters(BlobServiceClient client, string? secret)
{
    private readonly BlobContainerClient container = client.GetBlobContainerClient("counters");
    /// <summary>Only the API can link an address to its counter.</summary>
    private readonly byte[] addressKey = SHA256.HashData(Encoding.UTF8.GetBytes($"address:{secret}"));

    public Task CreateContainerAsync() => container.CreateIfNotExistsAsync();

    /// <summary>Adds one byte to a small file. Storage itself refuses it above the limit, also for requests at the same time.</summary>
    public async Task<bool> CountAsync(string name, int limit)
    {
        if (limit <= 0) return false;
        var blob = container.GetAppendBlobClient(name);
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

    public Task ResetAsync(string name) => container.GetAppendBlobClient(name).DeleteIfExistsAsync();

    /// <summary>The hash differs for every period, so that the counters do not show how often someone returns.</summary>
    public string HashAddress(IPAddress? address, string period) =>
        Convert.ToHexStringLower(HMACSHA256.HashData(addressKey, Encoding.UTF8.GetBytes($"{period}|{Network(address)}")));

    /// <summary>With IPv6, one connection usually has all addresses that start with the same 64 bits.</summary>
    private static string Network(IPAddress? address)
    {
        if (address is null) return "unknown";
        if (address.IsIPv4MappedToIPv6) address = address.MapToIPv4();
        return address.AddressFamily == AddressFamily.InterNetworkV6
            ? Convert.ToHexString(address.GetAddressBytes().AsSpan(0, 8))
            : address.ToString();
    }
}
