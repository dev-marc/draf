namespace Draf.Processing.Tests;

/// <summary>
/// The GPX the Android app writes, as fixed by mobile/tests/golden. The mobile tests compare the app's
/// own output with the same file, so together they show that the app and this library agree.
/// </summary>
public class AppGpxTests
{
    private static Stream Open() =>
        File.OpenRead(Path.Combine(AppContext.BaseDirectory, "fixtures", "app-two-segments.gpx"));

    private static RawPoint Point(double lat, double lon, double? ele, int minute, int second, int ms) =>
        new(lat, lon, ele, new DateTimeOffset(2026, 12, 23, 13, minute, second, ms, TimeSpan.Zero));

    [Fact]
    public void App_gpx_parses_with_the_same_segments_points_and_times()
    {
        using var stream = Open();
        var gpx = GpxParser.Parse(stream);

        Assert.Equal(0, gpx.InvalidPointCount);
        Assert.Equal(2, gpx.Segments.Count);
        Assert.Equal(
        [
            Point(-0.00003, -0.00002, -1.3, 5, 2, 7),
            Point(0.0000001, -0.0000004, 0, 5, 3, 20),
            Point(0.00003, 0.00002, null, 5, 4, 999),
            Point(0.0000612, 0.00004, 12.3, 5, 6, 500),
        ], gpx.Segments[0]);
        Assert.Equal(
        [
            Point(-45.1234567, -30.7654321, 1234.6, 6, 51, 0),
            Point(-45.12343, -30.7654321, 1234.4, 6, 52, 0),
            Point(-45.1234, -30.7654321, null, 6, 53, 0),
        ], gpx.Segments[1]);
    }

    [Fact]
    public void Special_characters_in_the_name_survive_and_forbidden_ones_are_gone()
    {
        using var stream = Open();

        Assert.Equal("Duin & <bos> \"één\" 'rondje' \U0001F3C3", GpxParser.Parse(stream).Name);
    }

    [Fact]
    public void App_gpx_can_be_analyzed_without_dropping_points_or_bridging_segments()
    {
        using var stream = Open();
        var run = RunAnalyzer.Analyze(stream);

        Assert.Equal(7, run.PointCount);
        Assert.Equal(0, run.DroppedPointCount);
        Assert.Equal([0, 0, 0, 0, 1, 1, 1], run.Points.Select(p => p.Segment));
        // 12.2 m in the first segment, 6.3 m in the second; bridging them would add thousands of km.
        Assert.InRange(run.DistanceM, 17.5, 19.5);
    }
}
