using Azure.Storage.Blobs;
using Microsoft.Extensions.Configuration;

namespace Draf.Api;

/// <summary>The settings of the cloud backup. See infra/share.bicep.</summary>
public sealed record BackupOptions
{
    /// <summary>Connection string of the storage account, the same as for shared runs.</summary>
    public string? Storage { get; init; }

    /// <summary>Whether new backups and runs are accepted. Restoring and deleting always keep working.</summary>
    public bool Enabled { get; init; }

    /// <summary>Per address.</summary>
    public int MaxNewPerDayPerAddress { get; init; } = 5;

    public int MaxNewPerDay { get; init; } = 50;

    public int MaxUploadsPerDayPerBackup { get; init; } = 1000;

    public int MaxUploadsPerDay { get; init; } = 5000;

    /// <summary>Of one backup.</summary>
    public long MaxBytes { get; init; } = 1024L * 1024 * 1024;

    /// <summary>How long one request may spend on the clean-up.</summary>
    public TimeSpan CleanUpTime { get; init; } = TimeSpan.FromSeconds(5);

    /// <summary>Null when the Azure template was not run yet for the cloud backup.</summary>
    public static BackupOptions? From(IConfiguration settings)
    {
        if (string.IsNullOrWhiteSpace(settings["BACKUP_ENABLED"]) || string.IsNullOrWhiteSpace(settings["SHARE_STORAGE"])) return null;
        var defaults = new BackupOptions();
        return new BackupOptions
        {
            Storage = settings["SHARE_STORAGE"],
            // Anything but "true" stops uploads, also a typing mistake.
            Enabled = string.Equals(settings["BACKUP_ENABLED"]?.Trim(), "true", StringComparison.OrdinalIgnoreCase),
            MaxNewPerDayPerAddress = Number("BACKUP_MAX_NEW_PER_ADDRESS", defaults.MaxNewPerDayPerAddress),
            MaxNewPerDay = Number("BACKUP_MAX_NEW_PER_DAY", defaults.MaxNewPerDay),
            MaxUploadsPerDayPerBackup = Number("BACKUP_MAX_UPLOADS_PER_BACKUP", defaults.MaxUploadsPerDayPerBackup),
            MaxUploadsPerDay = Number("BACKUP_MAX_UPLOADS_PER_DAY", defaults.MaxUploadsPerDay),
        };

        int Number(string name, int otherwise) =>
            int.TryParse(settings[name], out var value) && value >= 0 ? value : otherwise;
    }

    public BackupStore CreateStore(TimeProvider time) => new(new BlobServiceClient(Storage), this, time);
}
