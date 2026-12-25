using Azure.Storage.Blobs;
using Microsoft.Extensions.Configuration;

namespace Draf.Api;

/// <summary>The settings of the Static Web App. See infra/share.bicep.</summary>
public sealed record SharingOptions
{
    /// <summary>Connection string of the storage account.</summary>
    public string? Storage { get; init; }

    /// <summary>Whether new runs can be shared. Existing links always keep working.</summary>
    public bool Enabled { get; init; }

    public int MaxPerHourPerAddress { get; init; } = 20;

    public int MaxPerDay { get; init; } = 200;

    /// <summary>How many addresses Azure itself adds to X-Forwarded-For after the address of the sender.</summary>
    public int TrustedProxies { get; init; }

    public static SharingOptions From(IConfiguration settings)
    {
        var defaults = new SharingOptions();
        return new SharingOptions
        {
            Storage = settings["SHARE_STORAGE"],
            // Anything but "true" stops sharing, also a typing mistake.
            Enabled = string.Equals(settings["SHARE_ENABLED"]?.Trim(), "true", StringComparison.OrdinalIgnoreCase),
            MaxPerHourPerAddress = Number("SHARE_MAX_PER_HOUR", defaults.MaxPerHourPerAddress),
            MaxPerDay = Number("SHARE_MAX_PER_DAY", defaults.MaxPerDay),
            TrustedProxies = Number("SHARE_TRUSTED_PROXIES", defaults.TrustedProxies),
        };

        int Number(string name, int otherwise) =>
            int.TryParse(settings[name], out var value) && value >= 0 ? value : otherwise;
    }

    public SharedRunStore? CreateStore(TimeProvider time) =>
        string.IsNullOrWhiteSpace(Storage) ? null : new SharedRunStore(new BlobServiceClient(Storage), this, time);
}
