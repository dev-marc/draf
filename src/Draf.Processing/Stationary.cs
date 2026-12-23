namespace Draf.Processing;

/// <summary>
/// Finds periods of standing still. Speed between two points is not enough for that: GPS jitter looks like
/// slow running. A period counts when the positions stay within a few metres for some time.
/// </summary>
internal static class Stationary
{
    private const double RadiusM = 5;
    private const double MinDurationS = 10;
    private const double TrimM = 2.5;

    /// <summary>Far above what a real recording needs; bounds the CPU time a crafted file can cost.</summary>
    private const long MaxDistanceChecks = 50_000_000;

    /// <summary>Element i is true if the interval ending at point i was spent standing still.</summary>
    public static bool[] Find(IReadOnlyList<RawPoint> points, IReadOnlyList<double> t)
    {
        var result = new bool[points.Count];
        var next = 0;
        long checks = 0;
        for (var j = 0; j < points.Count - 1; j = next)
        {
            var k = j;
            while (k + 1 < points.Count && Geo.DistanceM(points[j], points[k + 1]) <= RadiusM) k++;

            checks += k - j + 1;
            if (checks > MaxDistanceChecks) throw new GpxException(GpxError.InvalidGpx);

            if (t[k] - t[j] < MinDurationS)
            {
                next = j + 1;
                continue;
            }

            double lat = 0, lon = 0;
            for (var i = j; i <= k; i++)
            {
                lat += points[i].Lat;
                lon += points[i].Lon;
            }
            var centre = new RawPoint(lat / (k - j + 1), lon / (k - j + 1), null, null);

            // Trim the approach and departure that happen to fall within the radius.
            int start = j, end = k;
            while (start < end && Geo.DistanceM(centre, points[start]) > TrimM) start++;
            while (end > start && Geo.DistanceM(centre, points[end]) > TrimM) end--;
            for (var i = start + 1; i <= end; i++) result[i] = true;

            // Nothing marked: skip the whole cluster instead of rescanning it from every point.
            next = end > start ? Math.Max(end, j + 1) : Math.Max(k, j + 1);
        }
        return result;
    }
}
