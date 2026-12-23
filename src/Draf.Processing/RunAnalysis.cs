namespace Draf.Processing;

public sealed record RunAnalysis(
    string? Name,
    DateTime StartedAt,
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

/// <summary>Index is 1-based. DurationS is moving time. The last split may be shorter than 1 km.</summary>
public sealed record Split(int Index, double DistanceM, double DurationS, double? ElevationGainM);

public sealed record TrackPoint(
    double T, double DistanceM, double Lat, double Lon, double? Ele, double? PaceSPerKm, int Segment);
