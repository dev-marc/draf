using System.Net;
using System.Text;
using Azure.Storage.Blobs;
using Azure.Storage.Blobs.Models;
using Draf.Api;
using Microsoft.Extensions.Configuration;
using Xunit;

namespace Draf.Api.Tests;

/// <summary>Against Azurite, the storage emulator: see the README in this folder.</summary>
public sealed class SharedRunApiTests : IAsyncLifetime
{
    private const string Azurite =
        "DefaultEndpointsProtocol=http;AccountName=devstoreaccount1;"
        + "AccountKey=Eby8vdM02xNOcqFlqUwJPLlmEtlCDXJ1OUzFT50uSRZ6IFsuFq2UVErCz4I6tq/K1SZFPTOtr/KBHBeksoGMGw==;"
        + "BlobEndpoint=http://127.0.0.1:10000/devstoreaccount1;";

    private static readonly BlobServiceClient Client = new(Azurite);
    private static readonly string Code = new('c', 43);

    /// <summary>Every test starts on its own day, so that the counters of tests do not mix.</summary>
    private static int day;
    private readonly FakeTime time = new(new DateTimeOffset(2030, 1, 1, 12, 0, 0, TimeSpan.Zero)
        .AddDays(30 * Interlocked.Increment(ref day)));

    private static readonly SharingOptions Options = new() { Storage = Azurite, Enabled = true };

    public async ValueTask InitializeAsync()
    {
        await Store(Options).CreateContainersAsync();
        await foreach (var blob in Client.GetBlobContainerClient("counters").GetBlobsAsync())
        {
            if (blob.Name.Contains(time.GetUtcNow().ToString("yyyyMMdd"), StringComparison.Ordinal))
            {
                await Client.GetBlobContainerClient("counters").DeleteBlobAsync(blob.Name);
            }
        }
    }

    public ValueTask DisposeAsync() => ValueTask.CompletedTask;

    private SharedRunStore Store(SharingOptions options) => new(Client, options, time);
    private SharedRunApi Api(SharingOptions? options = null) => new(Store(options ?? Options));

    private static string NewId() =>
        Convert.ToBase64String(Guid.NewGuid().ToByteArray()).TrimEnd('=').Replace('+', '-').Replace('/', '_');

    private static Task<Answer> Upload(SharedRunApi api, string id, string? code = null, string text = "secret", string from = "203.0.113.7") =>
        api.UploadAsync(id, code ?? Code, new MemoryStream(Encoding.UTF8.GetBytes(text)), from);

    private static async Task<bool> FileExists(string id) =>
        await Client.GetBlobContainerClient("runs").GetBlobClient(id).ExistsAsync(TestContext.Current.CancellationToken);

    [Fact]
    public async Task Gives_back_exactly_what_was_uploaded()
    {
        var id = NewId();
        var created = await Upload(Api(), id);
        Assert.Equal(HttpStatusCode.Created, created.Status);
        Assert.Equal(time.GetUtcNow().AddDays(7), created.ExpiresAt);
        var answer = await Api().GetAsync(id);
        Assert.Equal((HttpStatusCode.OK, "secret"), (answer.Status, answer.Content!.ToString()));
    }

    [Fact]
    public async Task Refuses_a_run_after_exactly_seven_days_while_its_file_still_exists()
    {
        var id = NewId();
        await Upload(Api(), id);
        time.Now += TimeSpan.FromDays(7) - TimeSpan.FromMilliseconds(1);
        Assert.Equal(HttpStatusCode.OK, (await Api().GetAsync(id)).Status);
        time.Now += TimeSpan.FromMilliseconds(1);
        Assert.Equal(HttpStatusCode.NotFound, (await Api().GetAsync(id)).Status);
        Assert.True(await FileExists(id));
    }

    [Fact]
    public async Task Removes_a_run_and_its_file_only_with_the_right_code()
    {
        var id = NewId();
        await Upload(Api(), id);
        Assert.Equal(HttpStatusCode.Forbidden, (await Api().RemoveAsync(id, new string('x', 43))).Status);
        Assert.Equal(HttpStatusCode.BadRequest, (await Api().RemoveAsync(id, null)).Status);
        Assert.Equal(HttpStatusCode.OK, (await Api().GetAsync(id)).Status);

        Assert.Equal(HttpStatusCode.NoContent, (await Api().RemoveAsync(id, Code)).Status);
        Assert.False(await FileExists(id));
        Assert.Equal(HttpStatusCode.NotFound, (await Api().GetAsync(id)).Status);
        Assert.Equal(HttpStatusCode.NotFound, (await Api().RemoveAsync(id, Code)).Status);
    }

    [Fact]
    public async Task Stores_the_delete_code_only_as_a_hash_and_the_address_not_at_all()
    {
        var id = NewId();
        await Upload(Api(), id);
        BlobProperties properties = await Client.GetBlobContainerClient("runs").GetBlobClient(id)
            .GetPropertiesAsync(cancellationToken: TestContext.Current.CancellationToken);
        Assert.Equal(["code", "expires"], properties.Metadata.Keys.Order());
        Assert.DoesNotContain(Code, properties.Metadata["code"]);
        await foreach (var blob in Client.GetBlobContainerClient("counters").GetBlobsAsync(cancellationToken: TestContext.Current.CancellationToken))
        {
            Assert.DoesNotContain("203.0.113", blob.Name);
        }
    }

    [Fact]
    public async Task Never_overwrites_a_run()
    {
        var id = NewId();
        await Upload(Api(), id);
        Assert.Equal(HttpStatusCode.Conflict, (await Upload(Api(), id, new string('x', 43), "other")).Status);
        Assert.Equal("secret", (await Api().GetAsync(id)).Content!.ToString());
        Assert.Equal(HttpStatusCode.NoContent, (await Api().RemoveAsync(id, Code)).Status);
    }

    [Fact]
    public async Task Limits_one_address_per_hour_also_for_requests_at_the_same_time()
    {
        var answers = await Task.WhenAll(Enumerable.Range(0, 30).Select(_ => Upload(Api(), NewId())));
        Assert.Equal(20, answers.Count(answer => answer.Status == HttpStatusCode.Created));
        Assert.Equal(10, answers.Count(answer => answer.Status == HttpStatusCode.TooManyRequests));
        Assert.Equal(HttpStatusCode.Created, (await Upload(Api(), NewId(), from: "203.0.113.8")).Status);
        time.Now += TimeSpan.FromHours(1);
        Assert.Equal(HttpStatusCode.Created, (await Upload(Api(), NewId())).Status);
    }

    [Fact]
    public async Task Limits_everyone_together_per_day_and_does_not_count_refused_senders()
    {
        var api = Api(Options with { MaxPerDay = 3, MaxPerHourPerAddress = 2 });
        var statuses = new List<HttpStatusCode>();
        foreach (var from in new[] { "10.0.0.1", "10.0.0.1", "10.0.0.1", "10.0.0.2", "10.0.0.3" })
        {
            statuses.Add((await Upload(api, NewId(), from: from)).Status);
        }
        Assert.Equal([HttpStatusCode.Created, HttpStatusCode.Created, HttpStatusCode.TooManyRequests,
            HttpStatusCode.Created, HttpStatusCode.TooManyRequests], statuses);
        time.Now += TimeSpan.FromDays(1);
        Assert.Equal(HttpStatusCode.Created, (await Upload(api, NewId())).Status);
    }

    [Fact]
    public async Task Counts_an_IPv6_connection_as_one_address()
    {
        var api = Api(Options with { MaxPerHourPerAddress = 1 });
        Assert.Equal(HttpStatusCode.Created, (await Upload(api, NewId(), from: "[2001:db8:1:2::1]:4000")).Status);
        Assert.Equal(HttpStatusCode.TooManyRequests, (await Upload(api, NewId(), from: "2001:db8:1:2:ffff::9")).Status);
        Assert.Equal(HttpStatusCode.Created, (await Upload(api, NewId(), from: "2001:db8:1:3::1")).Status);
    }

    [Fact]
    public async Task The_switch_stops_new_uploads_only()
    {
        var id = NewId();
        await Upload(Api(), id);
        var off = Api(Options with { Enabled = false });
        Assert.Equal((HttpStatusCode.ServiceUnavailable, "off"), await Failure(Upload(off, NewId())));
        Assert.Equal(HttpStatusCode.OK, (await off.GetAsync(id)).Status);
        Assert.Equal(HttpStatusCode.NoContent, (await off.RemoveAsync(id, Code)).Status);
    }

    [Fact]
    public async Task Accepts_five_megabytes_and_no_more()
    {
        var id = NewId();
        Assert.Equal(HttpStatusCode.Created, (await Upload(Api(), id, text: new string('a', SharedRunApi.MaxBytes))).Status);
        var other = NewId();
        Assert.Equal((HttpStatusCode.RequestEntityTooLarge, "too_large"),
            await Failure(Upload(Api(), other, text: new string('a', SharedRunApi.MaxBytes + 1))));
        Assert.False(await FileExists(other));
    }

    [Theory]
    [InlineData("short")]
    [InlineData("../../../../counters/x")]
    [InlineData("aaaaaaaaaaaaaaaaaaaaaa\n")]
    public async Task Refuses_an_id_that_the_app_cannot_have_made(string id)
    {
        Assert.Equal(HttpStatusCode.BadRequest, (await Upload(Api(), id)).Status);
        Assert.Equal(HttpStatusCode.NotFound, (await Api().GetAsync(id)).Status);
        Assert.Equal(HttpStatusCode.NotFound, (await Api().RemoveAsync(id, Code)).Status);
    }

    [Fact]
    public async Task Refuses_an_upload_without_content_or_delete_code()
    {
        Assert.Equal(HttpStatusCode.BadRequest, (await Upload(Api(), NewId(), text: "")).Status);
        Assert.Equal(HttpStatusCode.BadRequest, (await Upload(Api(), NewId(), code: "short")).Status);
    }

    [Fact]
    public async Task Answers_unavailable_without_storage()
    {
        var api = new SharedRunApi(new SharingOptions().CreateStore(TimeProvider.System));
        Assert.Equal(HttpStatusCode.ServiceUnavailable, (await Upload(api, NewId())).Status);
        Assert.Equal(HttpStatusCode.ServiceUnavailable, (await api.GetAsync(NewId())).Status);
        Assert.Equal(HttpStatusCode.ServiceUnavailable, (await api.RemoveAsync(NewId(), Code)).Status);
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
        Assert.Equal(expected, SharedRunApi.SenderOf(header, proxies)?.ToString());

    [Theory]
    [InlineData("true", true)]
    [InlineData("True ", true)]
    [InlineData("false", false)]
    [InlineData("treu", false)]
    [InlineData(null, false)]
    public void Shares_only_when_the_switch_says_true(string? value, bool expected)
    {
        var settings = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?> { ["SHARE_ENABLED"] = value, ["SHARE_MAX_PER_DAY"] = "50", ["SHARE_MAX_PER_HOUR"] = "many" })
            .Build();
        var options = SharingOptions.From(settings);
        Assert.Equal((expected, 50, 20), (options.Enabled, options.MaxPerDay, options.MaxPerHourPerAddress));
    }

    private static async Task<(HttpStatusCode, string?)> Failure(Task<Answer> answer) => ((await answer).Status, (await answer).Error);

    private sealed class FakeTime(DateTimeOffset now) : TimeProvider
    {
        public DateTimeOffset Now { get; set; } = now;
        public override DateTimeOffset GetUtcNow() => Now;
    }
}
