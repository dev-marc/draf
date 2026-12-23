namespace Draf.Processing;

public static class RunAnalyzer
{
    private const double MovingSpeedMps = 0.5;
    private const double PaceHalfWindowS = 15;
    private const double SplitM = 1000;

    // Far beyond any real run. They bound the work and output a crafted file can cause.
    private const double MaxElapsedS = 30 * 24 * 3600;
    private const double MaxDistanceM = 2_000_000;

    public static RunAnalysis Analyze(Stream gpx, GpxLimits? limits = null) => Analyze(GpxParser.Parse(gpx, limits));

    public static RunAnalysis Analyze(GpxDocument gpx)
    {
        var total = gpx.InvalidPointCount + gpx.Segments.Sum(s => s.Count);
        var timed = gpx.Segments
            .Select(s => s.Where(p => p.Time is not null).ToList())
            .Where(s => s.Count > 0)
            .OrderBy(s => s.Min(p => p.Time))
            .ToList();

        if (timed.Count == 0)
            throw new GpxException(gpx.Segments.Count == 0 ? GpxError.NoPoints : GpxError.NoTimestamps);

        // Times must increase strictly across the whole file; duplicates and jumps back are dropped.
        DateTimeOffset? last = null;
        var segments = new List<List<RawPoint>>();
        foreach (var segment in timed)
        {
            var ordered = new List<RawPoint>(segment.Count);
            foreach (var p in segment)
            {
                if (p.Time <= last) continue;
                ordered.Add(p);
                last = p.Time;
            }
            segments.AddRange(OutlierFilter.Apply(ordered));
        }

        var start = segments[0][0].Time!.Value;
        var elapsed = (segments[^1][^1].Time!.Value - start).TotalSeconds;
        if (elapsed > MaxElapsedS) throw new GpxException(GpxError.InvalidGpx);
        var points = new List<TrackPoint>();
        var splits = new SplitBuilder(segments.Any(s => s.Count(p => p.Ele is not null) > 1));
        double distance = 0, moving = 0, gain = 0, loss = 0;
        var hasElevation = false;

        for (var segment = 0; segment < segments.Count; segment++)
        {
            var raw = segments[segment];
            var t = raw.Select(p => (p.Time!.Value - start).TotalSeconds).ToArray();
            var ele = Elevation.Filter(t, raw.Select(p => p.Ele).ToArray());
            var d = new double[raw.Count];
            var previousEle = ele.FirstOrDefault(e => e is not null);
            hasElevation |= previousEle is not null;
            d[0] = distance;
            var still = Stationary.Find(raw, t);

            for (var i = 1; i < raw.Count; i++)
            {
                var step = Geo.DistanceM(raw[i - 1], raw[i]);
                var dt = t[i] - t[i - 1];
                var isMoving = !still[i] && step / dt >= MovingSpeedMps;

                var rise = 0.0;
                if (ele[i] is { } e)
                {
                    var delta = e - previousEle!.Value;
                    previousEle = e;
                    rise = Math.Max(delta, 0);
                    gain += rise;
                    loss += Math.Max(-delta, 0);
                }

                if (isMoving)
                {
                    // Checked before splitting: this caps the number of splits.
                    if (distance + step > MaxDistanceM) throw new GpxException(GpxError.InvalidGpx);
                    distance += step;
                    moving += dt;
                    splits.Add(step, dt, rise);
                }
                else
                {
                    splits.Add(0, 0, rise);
                }
                d[i] = distance;
            }

            for (int i = 0, lo = 0, hi = 0; i < raw.Count; i++)
            {
                while (lo < i - 1 && t[i] - t[lo] > PaceHalfWindowS) lo++;
                hi = Math.Max(hi, Math.Min(i + 1, raw.Count - 1));
                while (hi + 1 < raw.Count && t[hi + 1] - t[i] <= PaceHalfWindowS) hi++;

                var span = t[hi] - t[lo];
                var covered = d[hi] - d[lo];
                double? pace = span > 0 && covered / span >= MovingSpeedMps ? Round(span / covered * 1000) : null;

                points.Add(new TrackPoint(
                    Round(t[i]), Round(d[i]), raw[i].Lat, raw[i].Lon, raw[i].Ele, pace, segment));
            }
        }

        return new RunAnalysis(
            gpx.Name,
            start.UtcDateTime,
            Round(distance),
            Round(elapsed),
            Round(moving),
            Pace(moving, distance),
            Pace(elapsed, distance),
            hasElevation ? Round(gain) : null,
            hasElevation ? Round(loss) : null,
            points.Count,
            total - points.Count,
            splits.Build(),
            points);
    }

    private static double? Pace(double seconds, double metres) =>
        metres >= 1 && seconds > 0 ? Round(seconds / metres * 1000) : null;

    private static double Round(double value) => Math.Round(value, 1, MidpointRounding.AwayFromZero);

    private sealed class SplitBuilder(bool hasElevation)
    {
        private readonly List<Split> _splits = [];
        private double _distance, _duration, _gain;

        public void Add(double distance, double duration, double gain)
        {
            // Divide an interval that crosses a kilometre boundary proportionally.
            while (_distance + distance >= SplitM)
            {
                var fraction = (SplitM - _distance) / distance;
                _distance = SplitM;
                _duration += duration * fraction;
                _gain += gain * fraction;
                Close();
                distance *= 1 - fraction;
                duration *= 1 - fraction;
                gain *= 1 - fraction;
            }
            _distance += distance;
            _duration += duration;
            _gain += gain;
        }

        public IReadOnlyList<Split> Build()
        {
            if (_distance >= 1) Close();
            return _splits;
        }

        private void Close()
        {
            _splits.Add(new Split(
                _splits.Count + 1, Round(_distance), Round(_duration), hasElevation ? Round(_gain) : null));
            _distance = _duration = _gain = 0;
        }
    }
}
