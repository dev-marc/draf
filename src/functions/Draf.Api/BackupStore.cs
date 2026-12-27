using System.Diagnostics;
using System.Globalization;
using System.Net;
using System.Security.Cryptography;
using System.Text;
using Azure;
using Azure.Storage.Blobs;
using Azure.Storage.Blobs.Models;

namespace Draf.Api;

public enum BackupStatus
{
    Ok,
    /// <summary>The backup or the file does not exist, or the backup was not used for a year.</summary>
    Missing,
    WrongKey,
    /// <summary>Turned off or replaced on a phone.</summary>
    Closed,
    Exists,
    TooMany,
    /// <summary>The backup has reached its largest size.</summary>
    Full,
    Off,
}

public readonly record struct BackupResult(BackupStatus Status, IReadOnlyList<string>? Files = null, BinaryData? Content = null);

/// <summary>
/// Keeps encrypted runs in one folder per backup. It cannot read them: the password stays on the phone.
/// See .docs/adr/adr-010-cloud-backup-with-one-password.md.
/// </summary>
/// <remarks>
/// <c>info/{id}</c> is a file without content for each backup, with the hash of its access key, its state and the time
/// of the last contact. The runs are in <c>files/{id}/{name}</c>.
/// </remarks>
public sealed class BackupStore(BlobServiceClient client, BackupOptions options, TimeProvider time)
{
    private const string KeyField = "key";
    private const string ContactField = "contact";
    private const string StateField = "state";
    /// <summary>Nothing may be added. The files are being deleted or are already gone.</summary>
    private const string Closed = "closed";
    /// <summary>Not used for a year. For the app it does not exist any more.</summary>
    private const string Expired = "expired";
    private const string EmptiedField = "emptied";
    /// <summary>When the clean-up last started to delete the files of an expired backup.</summary>
    private const string SinceField = "since";
    /// <summary>Longer than one round of the clean-up can take.</summary>
    private static readonly TimeSpan RoundTime = TimeSpan.FromMinutes(5);

    private const int MaxRoundsPerDay = 100;

    private readonly BlobContainerClient backups = client.GetBlobContainerClient("backups");
    private readonly Counters counters = new(client, options.Storage);
    /// <summary>The day on which this process saw that the clean-up was done or under way.</summary>
    private string? cleanedDay;

    private sealed record Info(IDictionary<string, string> Fields, ETag Tag)
    {
        public string? State => Fields.TryGetValue(StateField, out var state) ? state : null;
        public bool IsEmptied => Fields.ContainsKey(EmptiedField);

        /// <summary>Null when it cannot be read. Such a backup is never cleaned up.</summary>
        public DateTimeOffset? Contact => Time(ContactField);
        public DateTimeOffset? Since => Time(SinceField);

        private DateTimeOffset? Time(string field) =>
            Fields.TryGetValue(field, out var text) && long.TryParse(text, CultureInfo.InvariantCulture, out var at)
                ? DateTimeOffset.FromUnixTimeMilliseconds(at) : null;
    }

    public async Task CreateContainersAsync()
    {
        await backups.CreateIfNotExistsAsync();
        await counters.CreateContainerAsync();
    }

    /// <summary>Makes a backup. The same request again is fine, because the app may have missed the first answer.</summary>
    public async Task<BackupResult> CreateAsync(string id, string accessKey, IPAddress? address)
    {
        var info = await FindAsync(id);
        if (info is not null)
        {
            var status = Check(info, accessKey);
            if (status != BackupStatus.Missing) return new(status);
        }
        if (!options.Enabled) return new(BackupStatus.Off);
        // The clean-up may still be deleting files. It must not take new ones with it.
        if (info?.Since > time.GetUtcNow() - RoundTime) return new(BackupStatus.TooMany);
        var day = Day();
        // The address first, so that one sender who is over the limit does not use up the day of everyone else.
        if (!await counters.CountAsync($"backup-new-address/{day}/{counters.HashAddress(address, day)}", options.MaxNewPerDayPerAddress)
            || !await counters.CountAsync($"backup-new/{day}", options.MaxNewPerDay))
        {
            return new(BackupStatus.TooMany);
        }
        // What is left of a backup that was not used for a year must not come back.
        if (info is not null) await EmptyAsync(id, () => false);
        try
        {
            await InfoFile(id).UploadAsync(BinaryData.Empty, new BlobUploadOptions
            {
                Metadata = new Dictionary<string, string> { [KeyField] = Hash(accessKey), [ContactField] = Now() },
                Conditions = info is null ? new() { IfNoneMatch = ETag.All } : new() { IfMatch = info.Tag },
            });
            return new(BackupStatus.Ok);
        }
        catch (RequestFailedException error) when (error.Status is 404 or 409 or 412)
        {
            // Another request, or the clean-up, was first.
            var now = await FindAsync(id);
            return new(now is null ? BackupStatus.TooMany : Check(now, accessKey));
        }
    }

    /// <summary>Gives the names of the files, and counts as contact.</summary>
    public async Task<BackupResult> OpenAsync(string id, string accessKey)
    {
        // Again when something else changed it at the same moment, such as the clean-up.
        for (var tries = 0; tries < 5; tries++)
        {
            var info = await FindAsync(id);
            var status = Check(info, accessKey);
            if (status != BackupStatus.Ok) return new(status);
            if (!await SaveAsync(id, info!, (ContactField, Now()))) continue;
            var files = new List<string>();
            var prefix = Folder(id);
            await foreach (var file in backups.GetBlobsAsync(BlobTraits.None, BlobStates.None, prefix, default))
            {
                files.Add(file.Name[prefix.Length..]);
            }
            return new(BackupStatus.Ok, files);
        }
        return new(BackupStatus.TooMany);
    }

    public async Task<BackupResult> AddAsync(string id, string accessKey, string name, BinaryData content)
    {
        var status = Check(await FindAsync(id), accessKey);
        if (status != BackupStatus.Ok) return new(status);
        if (!options.Enabled) return new(BackupStatus.Off);
        var day = Day();
        if (!await counters.CountAsync($"backup-uploads-of/{day}/{id}", options.MaxUploadsPerDayPerBackup)
            || !await counters.CountAsync($"backup-uploads/{day}", options.MaxUploadsPerDay))
        {
            return new(BackupStatus.TooMany);
        }
        var file = File(id, name);
        try
        {
            await file.UploadAsync(content, new BlobUploadOptions { Conditions = new() { IfNoneMatch = ETag.All } });
        }
        catch (RequestFailedException error) when (error.Status is 409 or 412)
        {
            return new(BackupStatus.Exists);
        }
        // Checked afterwards, so that it is also right for requests at the same time: none of them can miss the others.
        status = Check(await FindAsync(id), accessKey);
        if (status == BackupStatus.Ok && await SizeAsync(id) > options.MaxBytes) status = BackupStatus.Full;
        if (status != BackupStatus.Ok) await file.DeleteIfExistsAsync();
        return new(status);
    }

    public async Task<BackupResult> ReadAsync(string id, string accessKey, string name)
    {
        var status = Check(await FindAsync(id), accessKey);
        if (status != BackupStatus.Ok) return new(status);
        try
        {
            return new(BackupStatus.Ok, Content: (await File(id, name).DownloadContentAsync()).Value.Content);
        }
        catch (RequestFailedException error) when (error.Status == 404)
        {
            // Not Missing: the app must not think that the whole backup is gone.
            return new(BackupStatus.Ok);
        }
    }

    /// <summary>Also fine when the file does not exist.</summary>
    public async Task<BackupResult> RemoveAsync(string id, string accessKey, string name)
    {
        var status = Check(await FindAsync(id), accessKey);
        if (status == BackupStatus.Ok) await File(id, name).DeleteIfExistsAsync();
        return new(status);
    }

    /// <summary>Deletes all runs. A marker stays, so that another phone does not upload them again.</summary>
    public async Task<BackupResult> CloseAsync(string id, string accessKey)
    {
        for (var tries = 0; tries < 5; tries++)
        {
            var info = await FindAsync(id);
            var status = Check(info, accessKey);
            if (status is not (BackupStatus.Ok or BackupStatus.Closed)) return new(status);
            // First the state, so that nothing can be added any more.
            if (status == BackupStatus.Ok && !await SaveAsync(id, info!, (StateField, Closed), (ContactField, Now()))) continue;
            await EmptyAsync(id, () => false);
            await MarkEmptiedAsync(id);
            return new(BackupStatus.Ok);
        }
        return new(BackupStatus.TooMany);
    }

    /// <summary>
    /// Deletes backups that were not used for a year. Does nothing when that was already done today. Stops when its time
    /// is up; a later request then goes on. Returns whether it ran.
    /// </summary>
    public async Task<bool> CleanUpAsync()
    {
        var day = Day();
        if (cleanedDay == day) return false;
        var turn = $"backup-clean-up/{day}";
        // Also when it fails every time, it must not slow down every request.
        var isMine = await counters.CountAsync(turn, 1) && await counters.CountAsync($"backup-clean-up-rounds/{day}", MaxRoundsPerDay);
        cleanedDay = day;
        if (!isMine) return false;

        var watch = Stopwatch.StartNew();
        var isDone = false;
        try
        {
            isDone = await CleanUpAsync(() => watch.Elapsed >= options.CleanUpTime);
        }
        finally
        {
            if (!isDone)
            {
                await counters.ResetAsync(turn);
                cleanedDay = null;
            }
        }
        return true;
    }

    private async Task<bool> CleanUpAsync(Func<bool> isTimeUp)
    {
        var before = time.GetUtcNow().AddYears(-1);
        await foreach (var file in backups.GetBlobsAsync(BlobTraits.Metadata, BlobStates.None, InfoPrefix, default))
        {
            if (isTimeUp()) return false;
            var id = file.Name[InfoPrefix.Length..];
            if (file.Properties.ETag is not { } tag) continue;
            var info = new Info(file.Metadata, tag);
            // In case turning off was cut off halfway.
            var mustEmpty = info.State == Closed && !info.IsEmptied;
            if (info.Contact is not { } contact || (contact > before && !mustEmpty)) continue;

            if (contact <= before && info.State != Closed)
            {
                // Storage refuses this when the app made contact since the list was made. The backup then stays.
                if (!await SaveAsync(id, info, (StateField, Expired), (SinceField, Now()))) continue;
            }
            if (!await EmptyAsync(id, isTimeUp)) return false;
            if (contact > before) await MarkEmptiedAsync(id);
            else await DeleteInfoAsync(id);
        }
        return true;
    }

    /// <summary>Not when a new backup took its place in the meantime.</summary>
    private async Task DeleteInfoAsync(string id)
    {
        if (await FindAsync(id) is not { State: not null } info) return;
        try
        {
            await InfoFile(id).DeleteIfExistsAsync(conditions: new() { IfMatch = info.Tag });
        }
        catch (RequestFailedException error) when (error.Status == 412)
        {
        }
    }

    private async Task MarkEmptiedAsync(string id)
    {
        if (await FindAsync(id) is { State: Closed } info) await SaveAsync(id, info, (EmptiedField, "1"));
    }

    /// <summary>False when the time was up first.</summary>
    private async Task<bool> EmptyAsync(string id, Func<bool> isTimeUp)
    {
        await foreach (var part in backups.GetBlobsAsync(BlobTraits.None, BlobStates.None, Folder(id), default).AsPages(pageSizeHint: 50))
        {
            if (isTimeUp()) return false;
            await Task.WhenAll(part.Values.Select(file => backups.GetBlobClient(file.Name).DeleteIfExistsAsync()));
        }
        return true;
    }

    private async Task<long> SizeAsync(string id)
    {
        long size = 0;
        await foreach (var file in backups.GetBlobsAsync(BlobTraits.None, BlobStates.None, Folder(id), default))
        {
            size += file.Properties.ContentLength ?? 0;
        }
        return size;
    }

    private async Task<Info?> FindAsync(string id)
    {
        try
        {
            var properties = (await InfoFile(id).GetPropertiesAsync()).Value;
            return new(properties.Metadata, properties.ETag);
        }
        catch (RequestFailedException error) when (error.Status == 404)
        {
            return null;
        }
    }

    /// <summary>False when it was changed or deleted since it was read.</summary>
    private async Task<bool> SaveAsync(string id, Info info, params (string Name, string Value)[] changes)
    {
        var fields = new Dictionary<string, string>(info.Fields);
        foreach (var (name, value) in changes) fields[name] = value;
        try
        {
            await InfoFile(id).SetMetadataAsync(fields, new() { IfMatch = info.Tag });
            return true;
        }
        catch (RequestFailedException error) when (error.Status is 404 or 412)
        {
            return false;
        }
    }

    private static BackupStatus Check(Info? info, string accessKey)
    {
        if (info is null) return BackupStatus.Missing;
        var expected = Encoding.UTF8.GetBytes(info.Fields.TryGetValue(KeyField, out var hash) ? hash : "");
        if (!CryptographicOperations.FixedTimeEquals(expected, Encoding.UTF8.GetBytes(Hash(accessKey)))) return BackupStatus.WrongKey;
        return info.State switch
        {
            null => BackupStatus.Ok,
            Expired => BackupStatus.Missing,
            _ => BackupStatus.Closed,
        };
    }

    private const string InfoPrefix = "info/";
    private static string Folder(string id) => $"files/{id}/";
    private BlobClient InfoFile(string id) => backups.GetBlobClient(InfoPrefix + id);
    private BlobClient File(string id, string name) => backups.GetBlobClient(Folder(id) + name);

    private string Day() => time.GetUtcNow().UtcDateTime.ToString("yyyyMMdd", CultureInfo.InvariantCulture);
    private string Now() => time.GetUtcNow().ToUnixTimeMilliseconds().ToString(CultureInfo.InvariantCulture);
    private static string Hash(string key) => Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(key)));
}
