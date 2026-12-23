namespace Draf.Processing;

internal static class Geo
{
    private const double EarthRadiusM = 6_371_008.8;

    public static double DistanceM(RawPoint a, RawPoint b)
    {
        const double rad = Math.PI / 180;
        var sinLat = Math.Sin((b.Lat - a.Lat) * rad / 2);
        var sinLon = Math.Sin((b.Lon - a.Lon) * rad / 2);
        var h = sinLat * sinLat + Math.Cos(a.Lat * rad) * Math.Cos(b.Lat * rad) * sinLon * sinLon;
        return 2 * EarthRadiusM * Math.Asin(Math.Min(1, Math.Sqrt(h)));
    }
}
