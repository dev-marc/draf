using Draf.Processing;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Azure.Functions.Worker;
using Microsoft.Extensions.Logging;
using Microsoft.Net.Http.Headers;

namespace Draf.Api;

/// <summary>GPX test screen: analyses an upload and stores nothing. Has no login, so local only.</summary>
public sealed class AnalyzeFunction(ILogger<AnalyzeFunction> logger)
{
    private const string DefaultTimeZone = "Europe/Amsterdam";
    private static readonly GpxLimits Limits = new();

    [Function("Analyze")]
    public async Task<IActionResult> Run(
        [HttpTrigger(AuthorizationLevel.Anonymous, "post", Route = "v1/analyze")] HttpRequest request,
        CancellationToken cancellationToken)
    {
        if (Environment.GetEnvironmentVariable("DRAF_LOCAL") != "true")
            return new NotFoundResult();

        if (!MediaTypeHeaderValue.TryParse(request.ContentType, out var type)
            || !type.MediaType.Equals("application/gpx+xml", StringComparison.OrdinalIgnoreCase)
            || request.Headers.ContentEncoding.Any(e => !string.Equals(e, "identity", StringComparison.OrdinalIgnoreCase)))
            return await Reject(request, 415, "unsupported_type", cancellationToken);

        var timeZone = request.Query["timeZone"].ToString();
        if (timeZone.Length == 0) timeZone = DefaultTimeZone;
        if (!TimeZoneInfo.TryFindSystemTimeZoneById(timeZone, out var zone) || !zone.HasIanaId)
            return await Reject(request, 400, "invalid_time_zone", cancellationToken);

        try
        {
            using var body = await ReadBody(request, cancellationToken);
            var run = RunAnalyzer.Analyze(body, Limits);
            logger.LogInformation("Analysed upload of {Bytes} bytes, {Points} points", body.Length, run.PointCount);

            return new OkObjectResult(new AnalyzeResponse(
                run.Name, run.StartedAt, timeZone, run.DistanceM, run.ElapsedS, run.MovingS,
                run.MovingPaceSPerKm, run.ElapsedPaceSPerKm, run.ElevationGainM, run.ElevationLossM,
                run.PointCount, run.DroppedPointCount, run.Splits, run.Points));
        }
        catch (GpxException e)
        {
            return e.Error switch
            {
                GpxError.TooLarge => await Reject(request, 413, "too_large", cancellationToken),
                GpxError.NoTimestamps => Error(422, "no_timestamps"),
                GpxError.NoPoints => Error(422, "no_points"),
                _ => Error(422, "invalid_gpx"),
            };
        }
        catch (Exception e) when (e is not OperationCanceledException)
        {
            // Only the type: exception messages can quote file content.
            logger.LogError("Analysis failed with {ExceptionType}", e.GetType().Name);
            return Error(500, "internal_error");
        }
    }

    private static async Task<MemoryStream> ReadBody(HttpRequest request, CancellationToken cancellationToken)
    {
        if (request.ContentLength > Limits.MaxBytes) throw new GpxException(GpxError.TooLarge);

        var body = new MemoryStream();
        var buffer = new byte[81920];
        int read;
        while ((read = await request.Body.ReadAsync(buffer, cancellationToken)) > 0)
        {
            if (body.Length + read > Limits.MaxBytes) throw new GpxException(GpxError.TooLarge);
            body.Write(buffer, 0, read);
        }
        body.Position = 0;
        return body;
    }

    /// <summary>
    /// Discards the unread body before answering. The Functions host is still forwarding it, and answering
    /// early breaks that pipe, which turns the error into an empty 500.
    /// </summary>
    private static async Task<ObjectResult> Reject(
        HttpRequest request, int status, string code, CancellationToken cancellationToken)
    {
        await request.Body.CopyToAsync(Stream.Null, cancellationToken);
        return Error(status, code);
    }

    private static ObjectResult Error(int status, string code) => new(new { code }) { StatusCode = status };
}

public sealed record AnalyzeResponse(
    string? Name,
    DateTime StartedAt,
    string TimeZone,
    double DistanceM,
    double ElapsedS,
    double MovingS,
    double? MovingPaceSPerKm,
    double? ElapsedPaceSPerKm,
    double? ElevationGainM,
    double? ElevationLossM,
    int PointCount,
    int DroppedPointCount,
    IReadOnlyList<Split> Splits,
    IReadOnlyList<TrackPoint> Points);
