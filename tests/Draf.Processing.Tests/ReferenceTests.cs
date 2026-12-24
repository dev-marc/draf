using System.Runtime.CompilerServices;
using System.Text;
using System.Text.Encodings.Web;
using System.Text.Json;

namespace Draf.Processing.Tests;

/// <summary>
/// Keeps the results of this library for the TypeScript analysis, which must give the same ones.
/// Set DRAF_WRITE_REFERENCE=1 to write them.
/// </summary>
public class ReferenceTests
{
    private static readonly JsonSerializerOptions Json = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping,
    };

    private static string Folder([CallerFilePath] string file = "") =>
        Path.Combine(Path.GetDirectoryName(file)!, "..", "fixtures");

    private static object Result(Stream gpx)
    {
        try
        {
            var run = RunAnalyzer.Analyze(gpx);
            return new
            {
                run.Name,
                StartedAt = new DateTimeOffset(run.StartedAt).ToUnixTimeMilliseconds(),
                run.DistanceM, run.ElapsedS, run.MovingS, run.MovingPaceSPerKm, run.ElapsedPaceSPerKm,
                run.ElevationGainM, run.ElevationLossM, run.PointCount, run.DroppedPointCount, run.Splits,
                // Arrays keep the files small: t, distance, latitude, longitude, elevation, pace, segment.
                Points = run.Points.Select(p =>
                    new object?[] { p.T, p.DistanceM, p.Lat, p.Lon, p.Ele, p.PaceSPerKm, p.Segment }),
            };
        }
        catch (GpxException e)
        {
            return new { Error = e.Error.ToString() };
        }
    }

    private static void Check(string name, object result)
    {
        var path = Path.Combine(Folder(), "reference", name + ".json");
        var text = JsonSerializer.Serialize(result, Json) + "\n";
        if (Environment.GetEnvironmentVariable("DRAF_WRITE_REFERENCE") == "1") File.WriteAllText(path, text);
        Assert.Equal(text, File.ReadAllText(path).ReplaceLineEndings("\n"));
    }

    public static TheoryData<string> Files() =>
        new(Directory.GetFiles(Path.Combine(Folder(), "synthetic"), "*.gpx").Select(f => Path.GetFileNameWithoutExtension(f)!));

    [Theory]
    [MemberData(nameof(Files))]
    public void File_gives_the_saved_result(string name)
    {
        using var stream = File.OpenRead(Path.Combine(Folder(), "synthetic", name + ".gpx"));
        Check(name, Result(stream));
    }

    [Fact]
    public void Cases_give_the_saved_results()
    {
        var cases = JsonSerializer.Deserialize<Dictionary<string, string>>(
            File.ReadAllText(Path.Combine(Folder(), "reference", "cases.json")))!;
        Check("cases.expected", cases.ToDictionary(
            c => c.Key, c => Result(new MemoryStream(Encoding.UTF8.GetBytes(c.Value)))));
    }
}
