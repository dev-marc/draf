using System.Net;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Azure.Core;
using Azure.Core.Pipeline;
using Azure.Storage.Blobs;
using Azure.Storage.Blobs.Models;
using Draf.Api;
using Microsoft.Extensions.Configuration;
using Xunit;

namespace Draf.Api.Tests;

/// <summary>Against Azurite, the storage emulator: see src/functions/README.md.</summary>
public sealed class BackupApiTests : IAsyncLifetime
{
    private const string Azurite =
        "DefaultEndpointsProtocol=http;AccountName=devstoreaccount1;"
        + "AccountKey=Eby8vdM02xNOcqFlqUwJPLlmEtlCDXJ1OUzFT50uSRZ6IFsuFq2UVErCz4I6tq/K1SZFPTOtr/KBHBeksoGMGw==;"
        + "BlobEndpoint=http://127.0.0.1:10000/devstoreaccount1;";

    private static readonly BlobServiceClient Client = new(Azurite);
    private static readonly BlobContainerClient Container = Client.GetBlobContainerClient("backups");
    private static readonly BackupOptions Options = new() { Storage = Azurite, Enabled = true };
    private static readonly string Key = new('k', 43);
    private static readonly string OtherKey = new('x', 43);

    /// <summary>Every test has its own days, also when the tests run again, so that their counters do not mix.</summary>
    private readonly FakeTime time = new(new DateTimeOffset(2030, 1, 1, 12, 0, 0, TimeSpan.Zero)
        .AddDays(Random.Shared.Next(2_000_000)));

    public async ValueTask InitializeAsync() => await Store().CreateContainersAsync();
    public ValueTask DisposeAsync() => ValueTask.CompletedTask;

    /// <summary>A new one each time, like a new process.</summary>
    private BackupStore Store(BackupOptions? options = null) => new(Client, options ?? Options, time);
    private BackupApi Api(BackupOptions? options = null) => new(Store(options));

    private static string NewName() => Convert.ToBase64String(RandomNumberGenerator.GetBytes(16)).TrimEnd('=').Replace('+', '-').Replace('/', '_');
    private static MemoryStream Text(string text) => new(Encoding.UTF8.GetBytes(text));

    private async Task<string> NewBackup(params string[] names)
    {
        var id = NewName();
        // Its own address, so that the tests do not use up each other's limit.
        Assert.Equal(HttpStatusCode.NoContent, (await Api().CreateAsync(id, Key, $"10.{Random.Shared.Next(256)}.{Random.Shared.Next(256)}.1")).Status);
        foreach (var name in names) Assert.Equal(HttpStatusCode.NoContent, (await Api().AddAsync(id, Key, name, Text(name))).Status);
        return id;
    }

    private static string[] FilesOf(Answer answer) => [.. JsonSerializer.SerializeToElement(answer.Json).GetProperty("files")
        .EnumerateArray().Select(name => name.GetString()!).Order(StringComparer.Ordinal)];

    private static async Task<List<string>> Stored(string id)
    {
        var names = new List<string>();
        foreach (var prefix in new[] { $"info/{id}", $"files/{id}/" })
        {
            await foreach (var blob in Container.GetBlobsAsync(BlobTraits.None, BlobStates.None, prefix, TestContext.Current.CancellationToken)) names.Add(blob.Name);
        }
        return names;
    }

    private static void Is(HttpStatusCode status, string error, Answer answer) => Assert.Equal((status, error), (answer.Status, answer.Error));

    [Fact]
    public async Task Gives_back_exactly_what_was_uploaded()
    {
        string[] names = [.. new[] { NewName(), NewName() }.Order(StringComparer.Ordinal)];
        var id = await NewBackup(names);
        Assert.Equal(names, FilesOf(await Api().OpenAsync(id, Key)));
        foreach (var name in names) Assert.Equal(name, (await Api().ReadAsync(id, Key, name)).Content!.ToString());
        Is(HttpStatusCode.NotFound, "no_file", await Api().ReadAsync(id, Key, NewName()));
    }

    [Fact]
    public async Task Does_nothing_at_all_with_a_wrong_key()
    {
        var name = NewName();
        var id = await NewBackup(name);
        time.Now += TimeSpan.FromDays(300);
        foreach (var answer in new[]
        {
            await Api().CreateAsync(id, OtherKey, null), await Api().OpenAsync(id, OtherKey), await Api().CloseAsync(id, OtherKey),
            await Api().AddAsync(id, OtherKey, NewName(), Text("a")), await Api().ReadAsync(id, OtherKey, name), await Api().RemoveAsync(id, OtherKey, name),
        })
        {
            Is(HttpStatusCode.Forbidden, "wrong_key", answer);
        }
        Assert.Equal(2, (await Stored(id)).Count);
        // It did not count as contact either.
        time.Now += TimeSpan.FromDays(70);
        await Store().CleanUpAsync();
        Assert.Empty(await Stored(id));
    }

    [Fact]
    public async Task An_unknown_backup_does_not_exist_until_it_is_made()
    {
        var id = NewName();
        foreach (var answer in new[]
        {
            await Api().OpenAsync(id, Key), await Api().CloseAsync(id, Key), await Api().AddAsync(id, Key, NewName(), Text("a")),
            await Api().ReadAsync(id, Key, NewName()), await Api().RemoveAsync(id, Key, NewName()),
        })
        {
            Is(HttpStatusCode.NotFound, "not_found", answer);
        }
        Assert.Empty(await Stored(id));
    }

    [Fact]
    public async Task Making_a_backup_or_adding_a_file_again_changes_nothing()
    {
        var name = NewName();
        var id = await NewBackup(name);
        Assert.Equal(HttpStatusCode.NoContent, (await Api().CreateAsync(id, Key, null)).Status);
        Is(HttpStatusCode.Conflict, "exists", await Api().AddAsync(id, Key, name, Text("other")));
        Assert.Equal(name, (await Api().ReadAsync(id, Key, name)).Content!.ToString());
    }

    [Fact]
    public async Task Stores_the_key_only_as_a_hash_and_the_address_not_at_all()
    {
        var id = NewName();
        await Api().CreateAsync(id, Key, "203.0.113.9");
        BlobProperties properties = await Container.GetBlobClient($"info/{id}").GetPropertiesAsync(cancellationToken: TestContext.Current.CancellationToken);
        Assert.Equal(["contact", "key"], properties.Metadata.Keys.Order());
        Assert.DoesNotContain(Key, properties.Metadata["key"]);
        await foreach (var blob in Client.GetBlobContainerClient("counters").GetBlobsAsync(cancellationToken: TestContext.Current.CancellationToken))
        {
            Assert.DoesNotContain("203.0.113", blob.Name);
        }
    }

    [Fact]
    public async Task Removes_one_file()
    {
        string[] names = [NewName(), NewName()];
        var id = await NewBackup(names);
        Assert.Equal(HttpStatusCode.NoContent, (await Api().RemoveAsync(id, Key, names[0])).Status);
        Assert.Equal(HttpStatusCode.NoContent, (await Api().RemoveAsync(id, Key, names[0])).Status);
        Assert.Equal([names[1]], FilesOf(await Api().OpenAsync(id, Key)));
    }

    [Fact]
    public async Task Turning_off_deletes_all_files_of_this_backup_only_and_nothing_brings_it_back()
    {
        var other = await NewBackup(NewName());
        var name = NewName();
        // More than one page of the list.
        var id = await NewBackup([name, .. Enumerable.Range(0, 60).Select(_ => NewName())]);
        Assert.Equal(HttpStatusCode.NoContent, (await Api().CloseAsync(id, Key)).Status);
        Assert.Equal([$"info/{id}"], await Stored(id));
        Assert.Equal(2, (await Stored(other)).Count);

        Assert.Equal(HttpStatusCode.NoContent, (await Api().CloseAsync(id, Key)).Status);
        foreach (var answer in new[]
        {
            await Api().CreateAsync(id, Key, null), await Api().OpenAsync(id, Key), await Api().AddAsync(id, Key, NewName(), Text("a")),
            await Api().ReadAsync(id, Key, name), await Api().RemoveAsync(id, Key, name),
        })
        {
            Is(HttpStatusCode.Gone, "closed", answer);
        }
        Is(HttpStatusCode.Forbidden, "wrong_key", await Api().OpenAsync(id, OtherKey));
        Assert.Equal([$"info/{id}"], await Stored(id));
    }

    [Fact]
    public async Task An_upload_while_it_is_turned_off_leaves_nothing_behind()
    {
        var id = await NewBackup();
        var uploads = Enumerable.Range(0, 10).Select(_ => Api().AddAsync(id, Key, NewName(), Text("a"))).ToList();
        var close = Api().CloseAsync(id, Key);
        await Task.WhenAll([.. uploads, close]);
        Assert.Equal(HttpStatusCode.NoContent, (await close).Status);
        Assert.Equal([$"info/{id}"], await Stored(id));
    }

    [Fact]
    public async Task Deletes_a_backup_a_year_after_the_last_contact_and_not_a_moment_earlier()
    {
        string[] old = [NewName(), NewName()];
        var unused = await NewBackup(old);
        var used = await NewBackup(NewName(), NewName());
        var made = time.Now;

        time.Now = made.AddDays(1);
        await Api().OpenAsync(used, Key);

        time.Now = made.AddYears(1).AddMinutes(-1);
        Assert.True(await Store().CleanUpAsync());
        Assert.Equal(3, (await Stored(unused)).Count);

        // A day later is another day for the clean-up, and exactly a year minus a minute after the contact.
        time.Now = made.AddDays(1).AddYears(1).AddMinutes(-1);
        Assert.True(await Store().CleanUpAsync());
        Assert.Empty(await Stored(unused));
        Assert.Equal(3, (await Stored(used)).Count);
        Is(HttpStatusCode.NotFound, "not_found", await Api().OpenAsync(unused, Key));
        Assert.Equal(2, FilesOf(await Api().OpenAsync(used, Key)).Length);
    }

    [Fact]
    public async Task Keeps_a_backup_that_makes_contact_during_the_clean_up()
    {
        var name = NewName();
        var id = await NewBackup(name);
        time.Now = time.Now.AddYears(1);
        // The clean-up has already listed it as unused, and is about to mark it.
        var contact = new BeforeMarking(id, async () => Assert.Equal(BackupStatus.Ok, (await Store().OpenAsync(id, Key)).Status));
        var settings = new BlobClientOptions();
        settings.AddPolicy(contact, HttpPipelinePosition.PerCall);
        Assert.True(await new BackupStore(new(Azurite, settings), Options, time).CleanUpAsync());
        Assert.True(contact.IsDone);
        Assert.Equal([name], FilesOf(await Api().OpenAsync(id, Key)));
    }

    private sealed class BeforeMarking(string id, Func<Task> work) : HttpPipelinePolicy
    {
        public bool IsDone { get; private set; }

        public override async ValueTask ProcessAsync(HttpMessage message, ReadOnlyMemory<HttpPipelinePolicy> pipeline)
        {
            var uri = message.Request.Uri.ToUri();
            if (!IsDone && uri.AbsolutePath.EndsWith($"/info/{id}", StringComparison.Ordinal) && uri.Query.Contains("comp=metadata", StringComparison.Ordinal))
            {
                IsDone = true;
                await work();
            }
            await ProcessNextAsync(message, pipeline);
        }

        public override void Process(HttpMessage message, ReadOnlyMemory<HttpPipelinePolicy> pipeline) => ProcessNext(message, pipeline);
    }

    [Fact]
    public async Task Only_opening_counts_as_contact()
    {
        var name = NewName();
        var id = await NewBackup(name);
        time.Now += TimeSpan.FromDays(364);
        await Api().OpenAsync(id, Key);
        time.Now += TimeSpan.FromDays(364);
        await Store().CleanUpAsync();
        Assert.Equal(2, (await Stored(id)).Count);
    }

    [Fact]
    public async Task Forgets_a_backup_that_was_turned_off_after_a_year()
    {
        var id = await NewBackup(NewName());
        await Api().CloseAsync(id, Key);
        time.Now += TimeSpan.FromDays(364);
        await Store().CleanUpAsync();
        Assert.Single(await Stored(id));
        time.Now += TimeSpan.FromDays(3);
        await Store().CleanUpAsync();
        Assert.Empty(await Stored(id));
    }

    [Fact]
    public async Task Finishes_turning_off_when_that_was_cut_off()
    {
        var id = await NewBackup(NewName(), NewName());
        var info = Container.GetBlobClient($"info/{id}");
        BlobProperties properties = await info.GetPropertiesAsync(cancellationToken: TestContext.Current.CancellationToken);
        properties.Metadata["state"] = "closed";
        await info.SetMetadataAsync(properties.Metadata, cancellationToken: TestContext.Current.CancellationToken);
        await Store().CleanUpAsync();
        Assert.Equal([$"info/{id}"], await Stored(id));
        Is(HttpStatusCode.Gone, "closed", await Api().OpenAsync(id, Key));
    }

    [Fact]
    public async Task Cleans_up_once_a_day_also_for_requests_at_the_same_time()
    {
        var turns = await Task.WhenAll(Enumerable.Range(0, 10).Select(_ => Store().CleanUpAsync()));
        Assert.Single(turns, ran => ran);
        var store = Store();
        Assert.False(await store.CleanUpAsync());
        time.Now += TimeSpan.FromDays(1);
        Assert.True(await store.CleanUpAsync());
        Assert.False(await store.CleanUpAsync());
    }

    [Fact]
    public async Task Goes_on_with_the_next_request_when_its_time_is_up()
    {
        var id = await NewBackup(NewName());
        time.Now = time.Now.AddYears(1).AddDays(1);
        Assert.True(await Store(Options with { CleanUpTime = TimeSpan.Zero }).CleanUpAsync());
        Assert.NotEmpty(await Stored(id));
        Assert.True(await Store().CleanUpAsync());
        Assert.Empty(await Stored(id));
    }

    [Fact]
    public async Task A_failing_clean_up_does_not_reach_the_request()
    {
        var broken = new BlobServiceClient("DefaultEndpointsProtocol=http;AccountName=devstoreaccount1;AccountKey=AAAA;BlobEndpoint=http://127.0.0.1:10000/devstoreaccount1;");
        var store = new BackupStore(broken, Options, time);
        await Assert.ThrowsAnyAsync<Azure.RequestFailedException>(store.CleanUpAsync);
        await new BackupApi(store).CleanUpAsync();
        await new BackupApi(null).CleanUpAsync();
    }

    [Fact]
    public async Task A_returning_runner_can_start_again_but_not_while_the_clean_up_is_busy()
    {
        var old = NewName();
        var id = await NewBackup(old);
        time.Now = time.Now.AddYears(1).AddDays(1);
        // As when the clean-up was cut off right after it began.
        var info = Container.GetBlobClient($"info/{id}");
        BlobProperties properties = await info.GetPropertiesAsync(cancellationToken: TestContext.Current.CancellationToken);
        properties.Metadata["state"] = "expired";
        properties.Metadata["since"] = time.Now.ToUnixTimeMilliseconds().ToString();
        await info.SetMetadataAsync(properties.Metadata, cancellationToken: TestContext.Current.CancellationToken);

        Is(HttpStatusCode.NotFound, "not_found", await Api().OpenAsync(id, Key));
        Is(HttpStatusCode.TooManyRequests, "too_many", await Api().CreateAsync(id, Key, "10.9.9.9"));
        time.Now += TimeSpan.FromMinutes(6);
        Assert.Equal(HttpStatusCode.NoContent, (await Api().CreateAsync(id, Key, "10.9.9.9")).Status);
        Assert.Empty(FilesOf(await Api().OpenAsync(id, Key)));
        Assert.Equal(HttpStatusCode.NoContent, (await Api().AddAsync(id, Key, old, Text("new"))).Status);
        await Store().CleanUpAsync();
        Assert.Equal([old], FilesOf(await Api().OpenAsync(id, Key)));
    }

    [Fact]
    public async Task Limits_new_backups_per_address_and_in_total()
    {
        var answers = await Task.WhenAll(Enumerable.Range(0, 12).Select(_ => Api().CreateAsync(NewName(), Key, "203.0.113.7")));
        Assert.Equal(5, answers.Count(answer => answer.Status == HttpStatusCode.NoContent));
        Assert.Equal(7, answers.Count(answer => answer.Status == HttpStatusCode.TooManyRequests));

        time.Now += TimeSpan.FromDays(1);
        var two = Options with { MaxNewPerDay = 2 };
        var statuses = new List<HttpStatusCode>();
        foreach (var from in new[] { "10.0.0.1", "10.0.0.2", "10.0.0.3" }) statuses.Add((await Api(two).CreateAsync(NewName(), Key, from)).Status);
        Assert.Equal([HttpStatusCode.NoContent, HttpStatusCode.NoContent, HttpStatusCode.TooManyRequests], statuses);
    }

    [Fact]
    public async Task Counts_an_IPv6_connection_as_one_address()
    {
        var api = Api(Options with { MaxNewPerDayPerAddress = 1 });
        Assert.Equal(HttpStatusCode.NoContent, (await api.CreateAsync(NewName(), Key, "[2001:db8:1:2::1]:4000")).Status);
        Assert.Equal(HttpStatusCode.TooManyRequests, (await api.CreateAsync(NewName(), Key, "2001:db8:1:2:ffff::9")).Status);
        Assert.Equal(HttpStatusCode.NoContent, (await api.CreateAsync(NewName(), Key, "2001:db8:1:3::1")).Status);
    }

    [Theory]
    [InlineData("203.0.113.7", 0, "203.0.113.7")]
    [InlineData("203.0.113.7:51234", 0, "203.0.113.7")]
    [InlineData("1.1.1.1, 203.0.113.7:51234", 0, "203.0.113.7")] // The sender made up the first one.
    [InlineData("1.1.1.1, 203.0.113.7, 10.0.0.1:80", 1, "203.0.113.7")]
    [InlineData("203.0.113.7", 1, null)]
    [InlineData("nonsense", 0, null)]
    [InlineData(null, 0, null)]
    public void Takes_the_address_that_the_sender_cannot_choose(string? header, int proxies, string? expected) =>
        Assert.Equal(expected, BackupApi.SenderOf(header, proxies)?.ToString());

    [Fact]
    public async Task Limits_uploads_per_backup_and_in_total()
    {
        var (first, second) = (await NewBackup(), await NewBackup());
        var api = Api(Options with { MaxUploadsPerDayPerBackup = 3, MaxUploadsPerDay = 5 });
        var answers = await Task.WhenAll(Enumerable.Range(0, 8).Select(_ => api.AddAsync(first, Key, NewName(), Text("a"))));
        Assert.Equal(3, answers.Count(answer => answer.Status == HttpStatusCode.NoContent));
        answers = await Task.WhenAll(Enumerable.Range(0, 3).Select(_ => api.AddAsync(second, Key, NewName(), Text("a"))));
        Assert.Equal(2, answers.Count(answer => answer.Status == HttpStatusCode.NoContent));
        Assert.Equal(4, (await Stored(first)).Count);
        time.Now += TimeSpan.FromDays(1);
        Assert.Equal(HttpStatusCode.NoContent, (await api.AddAsync(second, Key, NewName(), Text("a"))).Status);
    }

    [Fact]
    public async Task Never_keeps_more_than_the_largest_size_also_for_uploads_at_the_same_time()
    {
        var id = await NewBackup();
        var api = Api(Options with { MaxBytes = 1000 });
        var answers = await Task.WhenAll(Enumerable.Range(0, 10).Select(_ => api.AddAsync(id, Key, NewName(), Text(new string('a', 300)))));
        var kept = answers.Count(answer => answer.Status == HttpStatusCode.NoContent);
        Assert.True(kept <= 3);
        Assert.All(answers.Where(answer => answer.Status != HttpStatusCode.NoContent), answer => Is(HttpStatusCode.RequestEntityTooLarge, "full", answer));
        Assert.Equal(kept, (await Stored(id)).Count - 1);
        while (kept++ < 3) Assert.Equal(HttpStatusCode.NoContent, (await api.AddAsync(id, Key, NewName(), Text(new string('a', 300)))).Status);
        Is(HttpStatusCode.RequestEntityTooLarge, "full", await api.AddAsync(id, Key, NewName(), Text(new string('a', 300))));
    }

    [Fact]
    public async Task The_switch_stops_only_new_backups_and_uploads()
    {
        string[] names = [NewName(), NewName()];
        var id = await NewBackup(names);
        var off = Api(Options with { Enabled = false });
        Is(HttpStatusCode.ServiceUnavailable, "off", await off.CreateAsync(NewName(), Key, null));
        Is(HttpStatusCode.ServiceUnavailable, "off", await off.AddAsync(id, Key, NewName(), Text("a")));
        Assert.Equal(2, FilesOf(await off.OpenAsync(id, Key)).Length);
        Assert.Equal(HttpStatusCode.OK, (await off.ReadAsync(id, Key, names[0])).Status);
        Assert.Equal(HttpStatusCode.NoContent, (await off.RemoveAsync(id, Key, names[0])).Status);
        Assert.Equal(HttpStatusCode.NoContent, (await off.CloseAsync(id, Key)).Status);
    }

    [Fact]
    public async Task Accepts_five_megabytes_and_no_more()
    {
        var id = await NewBackup();
        Assert.Equal(HttpStatusCode.NoContent, (await Api().AddAsync(id, Key, NewName(), Text(new string('a', BackupApi.MaxBytes)))).Status);
        Is(HttpStatusCode.RequestEntityTooLarge, "too_large", await Api().AddAsync(id, Key, NewName(), Text(new string('a', BackupApi.MaxBytes + 1))));
        Assert.Equal(2, (await Stored(id)).Count);
    }

    [Theory]
    [InlineData("short")]
    [InlineData("../../../../info/xxxxx")]
    [InlineData("aaaaaaaaaaaaaaaaaaaaaa\n")]
    public async Task Refuses_names_and_keys_that_the_app_cannot_have_made(string name)
    {
        var id = await NewBackup();
        foreach (var answer in new[]
        {
            await Api().CreateAsync(name, Key, null), await Api().OpenAsync(name, Key), await Api().CloseAsync(name, Key), await Api().OpenAsync(id, name), await Api().OpenAsync(id, null),
            await Api().AddAsync(id, Key, name, Text("a")), await Api().ReadAsync(id, Key, name), await Api().RemoveAsync(id, Key, name),
            await Api().AddAsync(id, Key, NewName(), Text("")),
        })
        {
            Is(HttpStatusCode.BadRequest, "invalid", answer);
        }
    }

    [Fact]
    public async Task Answers_unavailable_until_the_template_was_run()
    {
        static BackupOptions? From(params (string, string)[] settings) => BackupOptions.From(new ConfigurationBuilder()
            .AddInMemoryCollection(settings.ToDictionary(setting => setting.Item1, setting => (string?)setting.Item2)).Build());
        Assert.Null(From(("CLOUD_STORAGE", "x")));
        Assert.Null(From(("BACKUP_ENABLED", "true")));
        Assert.False(From(("CLOUD_STORAGE", "x"), ("BACKUP_ENABLED", "treu"))!.Enabled);
        var options = From(("CLOUD_STORAGE", "x"), ("BACKUP_ENABLED", "True "), ("BACKUP_MAX_NEW_PER_DAY", "7"), ("BACKUP_MAX_UPLOADS_PER_DAY", "many"))!;
        Assert.Equal((true, 7, 5000, 0), (options.Enabled, options.MaxNewPerDay, options.MaxUploadsPerDay, options.TrustedProxies));
        Assert.Equal(1, From(("CLOUD_STORAGE", "x"), ("BACKUP_ENABLED", "true"), ("CLOUD_TRUSTED_PROXIES", "1"))!.TrustedProxies);

        var api = new BackupApi(null);
        var id = NewName();
        foreach (var answer in new[]
        {
            await api.CreateAsync(id, Key, null), await api.OpenAsync(id, Key), await api.CloseAsync(id, Key), await api.AddAsync(id, Key, id, Text("a")),
            await api.ReadAsync(id, Key, id), await api.RemoveAsync(id, Key, id),
        })
        {
            Is(HttpStatusCode.ServiceUnavailable, "unavailable", answer);
        }
    }
}
