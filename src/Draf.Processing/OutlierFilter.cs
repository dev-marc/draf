namespace Draf.Processing;

/// <summary>Drops points that would require an impossible running speed.</summary>
internal static class OutlierFilter
{
    public const double MaxSpeedMps = 10;

    /// <summary>Number of mutually consistent points after which a jump is believed.</summary>
    private const int RelocationPoints = 5;

    /// <summary>
    /// Input is one segment with strictly increasing times. A lasting jump starts a new segment, so that it
    /// is never counted as distance.
    /// </summary>
    public static IEnumerable<List<RawPoint>> Apply(IReadOnlyList<RawPoint> segment)
    {
        var chain = new List<RawPoint>();
        var pending = new List<RawPoint>();

        foreach (var point in segment)
        {
            if (chain.Count == 0 || Plausible(chain[^1], point))
            {
                chain.Add(point);
                pending.Clear();
                continue;
            }

            if (pending.Count > 0 && !Plausible(pending[^1], point)) pending.Clear();
            pending.Add(point);

            if (pending.Count < RelocationPoints) continue;

            // A chain shorter than the threshold was itself the outlier (typically a bad first fix).
            if (chain.Count >= RelocationPoints) yield return chain;
            chain = pending;
            pending = [];
        }

        if (chain.Count > 0) yield return chain;
    }

    private static bool Plausible(RawPoint from, RawPoint to) =>
        Geo.DistanceM(from, to) <= MaxSpeedMps * (to.Time!.Value - from.Time!.Value).TotalSeconds;
}
