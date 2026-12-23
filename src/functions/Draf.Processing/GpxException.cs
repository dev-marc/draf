namespace Draf.Processing;

public enum GpxError { TooLarge, InvalidGpx, NoTimestamps, NoPoints }

/// <summary>Carries only a code: file content must never end up in messages or logs.</summary>
public sealed class GpxException(GpxError error) : Exception(error.ToString())
{
    public GpxError Error { get; } = error;
}
