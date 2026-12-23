using System.Text;

namespace Draf.Processing.Tests;

public class RunAnalyzerTests
{
    private static RunAnalysis Fixture(string name)
    {
        using var stream = File.OpenRead(Path.Combine(AppContext.BaseDirectory, "fixtures", name + ".gpx"));
        return RunAnalyzer.Analyze(stream);
    }

    private static void Near(double expected, double? actual, double tolerance)
    {
        Assert.NotNull(actual);
        Assert.InRange(actual.Value, expected - tolerance, expected + tolerance);
    }

    [Fact]
    public void Straight_climb_has_exact_distance_time_pace_splits_and_elevation()
    {
        var run = Fixture("straight-climb");

        Assert.Equal("Synthetic climb", run.Name);
        Assert.Equal(new DateTime(2026, 1, 1, 9, 0, 0, DateTimeKind.Utc), run.StartedAt);
        Near(2400, run.DistanceM, 12);
        Near(800, run.ElapsedS, 1);
        Near(800, run.MovingS, 1);
        Near(333.3, run.MovingPaceSPerKm, 2);
        Near(50, run.ElevationGainM, 2);
        Near(30, run.ElevationLossM, 2);
        Assert.Equal(801, run.PointCount);
        Assert.Equal(0, run.DroppedPointCount);
        Assert.Equal([1, 2, 3], run.Splits.Select(s => s.Index));
        Near(1000, run.Splits[0].DistanceM, 0.5);
        Near(333.3, run.Splits[0].DurationS, 1);
        Near(400, run.Splits[2].DistanceM, 2);
        Near(133.3, run.Splits[2].DurationS, 1);
        Near(run.ElevationGainM!.Value, run.Splits.Sum(s => s.ElevationGainM), 0.3);
        Near(333.3, run.Points[400].PaceSPerKm, 2);
    }

    [Fact]
    public void Segments_are_not_bridged()
    {
        var run = Fixture("two-segments");

        Near(1800, run.DistanceM, 9);
        Near(720, run.ElapsedS, 1);
        Near(600, run.MovingS, 1);
        Near(400, run.ElapsedPaceSPerKm, 2);
        Assert.Equal([0, 1], run.Points.Select(p => p.Segment).Distinct());
        Assert.Null(run.ElevationGainM);
        Assert.Null(run.ElevationLossM);
        Assert.All(run.Splits, s => Assert.Null(s.ElevationGainM));
    }

    [Fact]
    public void Jitter_while_standing_still_is_not_moving()
    {
        var run = Fixture("standstill");

        Near(600, run.DistanceM, 3);
        Near(260, run.ElapsedS, 1);
        Near(200, run.MovingS, 1);
    }

    [Fact]
    public void Spikes_duplicates_and_bad_coordinates_are_dropped()
    {
        var run = Fixture("spike");

        Near(600, run.DistanceM, 3);
        Assert.Equal(3, run.DroppedPointCount);
        Assert.Equal(200, run.PointCount);
        Assert.All(run.Points, p => Assert.Equal(0, p.Segment));
    }

    [Fact]
    public void A_bad_first_fix_is_dropped()
    {
        var run = Analyze(Gpx(Point(0.01, 0) + string.Concat(Enumerable.Range(1, 20).Select(t => Point(t * 0.00003, t)))));

        Assert.Equal(1, run.DroppedPointCount);
        Near(63.4, run.DistanceM, 1);
    }

    [Fact]
    public void A_lasting_jump_starts_a_new_segment_and_adds_no_distance()
    {
        var points = Enumerable.Range(0, 10).Select(t => Point(t * 0.00003, t))
            .Concat(Enumerable.Range(10, 10).Select(t => Point(0.01 + t * 0.00003, t)));

        var run = Analyze(Gpx(string.Concat(points)));

        Assert.Equal(0, run.DroppedPointCount);
        Assert.Equal(1, run.Points[^1].Segment);
        Near(60, run.DistanceM, 1);
    }

    [Theory]
    [InlineData("not xml", GpxError.InvalidGpx)]
    [InlineData("<kml/>", GpxError.InvalidGpx)]
    [InlineData("<gpx><trk><trkseg>", GpxError.InvalidGpx)]
    [InlineData("<gpx/><gpx/>", GpxError.InvalidGpx)]
    [InlineData("<!DOCTYPE gpx [<!ENTITY x SYSTEM \"file:///etc/passwd\">]><gpx><metadata><name>&x;</name></metadata></gpx>", GpxError.InvalidGpx)]
    [InlineData("<gpx/>", GpxError.NoPoints)]
    [InlineData("<gpx><trk><trkseg/></trk></gpx>", GpxError.NoPoints)]
    [InlineData("<gpx><trk><trkseg><trkpt lat=\"0\" lon=\"0\"/></trkseg></trk></gpx>", GpxError.NoTimestamps)]
    public void Rejects_bad_input(string gpx, GpxError expected) =>
        Assert.Equal(expected, Assert.Throws<GpxException>(() => Analyze(gpx)).Error);

    [Fact]
    public void Enforces_size_and_point_limits()
    {
        var gpx = Gpx(Point(0, 0) + Point(0.00001, 1));

        Assert.Equal(GpxError.TooLarge, Assert.Throws<GpxException>(() => Analyze(gpx, new GpxLimits(MaxBytes: 50))).Error);
        Assert.Equal(GpxError.TooLarge, Assert.Throws<GpxException>(() => Analyze(gpx, new GpxLimits(MaxPoints: 1))).Error);
    }

    [Fact]
    public void A_single_point_has_no_pace()
    {
        var run = Analyze(Gpx(Point(0, 0)));

        Assert.Equal(0, run.DistanceM);
        Assert.Null(run.MovingPaceSPerKm);
        Assert.Null(run.ElapsedPaceSPerKm);
        Assert.Empty(run.Splits);
    }

    [Theory]
    [InlineData(2_100_000, 179)] // the reported attack: ~20,000 km per step
    [InlineData(200_000, 17)] // within 30 days, but over the distance limit
    [InlineData(2_678_400, 0.001)] // longer than 30 days
    public void Rejects_implausible_totals(int stepSeconds, double lonStep)
    {
        var first = new DateTime(1000, 1, 1, 0, 0, 0, DateTimeKind.Utc);
        var points = Enumerable.Range(0, 200).Select(i => FormattableString.Invariant(
            $"<trkpt lat=\"0\" lon=\"{(i % 2) * lonStep}\"><time>{first.AddSeconds((double)i * stepSeconds):yyyy-MM-ddTHH:mm:ssZ}</time></trkpt>"));

        var error = Assert.Throws<GpxException>(() => Analyze(Gpx(string.Concat(points)))).Error;

        Assert.Equal(GpxError.InvalidGpx, error);
    }

    [Fact]
    public void An_ultra_with_a_long_pause_passes()
    {
        // 300 km in 100 s steps of 300 m, with a 10 hour stop halfway.
        var first = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc);
        var points = Enumerable.Range(0, 1001).Select(i => FormattableString.Invariant(
            $"<trkpt lat=\"{i * 0.0026979648:F8}\" lon=\"0\"><time>{first.AddSeconds(i * 100 + (i > 500 ? 36_000 : 0)):yyyy-MM-ddTHH:mm:ssZ}</time></trkpt>"));

        var run = Analyze(Gpx(string.Concat(points)));

        Near(299_700, run.DistanceM, 100); // the step spanning the pause is not moving
        Near(136_000, run.ElapsedS, 1);
        Assert.Equal(300, run.Splits.Count);
    }

    private static RunAnalysis Analyze(string gpx, GpxLimits? limits = null) =>
        RunAnalyzer.Analyze(new MemoryStream(Encoding.UTF8.GetBytes(gpx)), limits);

    private static string Gpx(string points) => $"<gpx><trk><trkseg>{points}</trkseg></trk></gpx>";

    private static string Point(double lat, int second) => FormattableString.Invariant(
        $"<trkpt lat=\"{lat:F8}\" lon=\"0\"><time>2026-01-01T09:00:{second:00}Z</time></trkpt>");
}
