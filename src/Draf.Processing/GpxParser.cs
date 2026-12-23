using System.Globalization;
using System.Xml;

namespace Draf.Processing;

public sealed record RawPoint(double Lat, double Lon, double? Ele, DateTimeOffset? Time);

public sealed record GpxDocument(string? Name, IReadOnlyList<IReadOnlyList<RawPoint>> Segments, int InvalidPointCount);

public sealed record GpxLimits(long MaxBytes = 20 * 1024 * 1024, int MaxPoints = 200_000, int MaxSegments = 10_000);

public static class GpxParser
{
    private const int MaxNameLength = 200;

    public static GpxDocument Parse(Stream stream, GpxLimits? limits = null)
    {
        limits ??= new GpxLimits();
        if (stream.CanSeek && stream.Length - stream.Position > limits.MaxBytes)
            throw new GpxException(GpxError.TooLarge);

        var settings = new XmlReaderSettings
        {
            DtdProcessing = DtdProcessing.Prohibit,
            XmlResolver = null,
            // Characters never outnumber bytes, so this also bounds non-seekable streams.
            MaxCharactersInDocument = limits.MaxBytes,
            IgnoreComments = true,
            IgnoreProcessingInstructions = true,
        };

        try
        {
            using var reader = XmlReader.Create(stream, settings);
            return new Reader(reader, limits).Read();
        }
        catch (Exception e) when (e is XmlException or ArgumentException or InvalidOperationException)
        {
            throw new GpxException(GpxError.InvalidGpx);
        }
    }

    private sealed class Reader(XmlReader xml, GpxLimits limits)
    {
        private readonly List<IReadOnlyList<RawPoint>> _segments = [];
        private string? _trackName;
        private string? _metadataName;
        private int _points;
        private int _invalid;

        public GpxDocument Read()
        {
            if (xml.MoveToContent() != XmlNodeType.Element || xml.LocalName != "gpx")
                throw new GpxException(GpxError.InvalidGpx);

            Children(name =>
            {
                if (name == "metadata")
                    Children(n => { if (n == "name") _metadataName ??= Name(); else xml.Skip(); });
                else if (name == "trk")
                    Track();
                else
                    xml.Skip();
            });

            // Read to the end so that trailing garbage is rejected.
            while (xml.Read()) { }

            return new GpxDocument(_trackName ?? _metadataName, _segments, _invalid);
        }

        private void Track() => Children(name =>
        {
            if (name == "name")
                _trackName ??= Name();
            else if (name == "trkseg")
                Segment();
            else
                xml.Skip();
        });

        private void Segment()
        {
            var points = new List<RawPoint>();
            Children(name =>
            {
                if (name == "trkpt") Point(points);
                else xml.Skip();
            });
            if (points.Count == 0) return;
            if (_segments.Count >= limits.MaxSegments) throw new GpxException(GpxError.TooLarge);
            _segments.Add(points);
        }

        private void Point(List<RawPoint> points)
        {
            if (++_points > limits.MaxPoints) throw new GpxException(GpxError.TooLarge);

            var lat = Number(xml.GetAttribute("lat"));
            var lon = Number(xml.GetAttribute("lon"));
            double? ele = null;
            DateTimeOffset? time = null;

            Children(name =>
            {
                if (name == "ele")
                {
                    var value = Number(xml.ReadElementContentAsString());
                    ele = value is >= -500 and <= 10_000 ? value : null;
                }
                else if (name == "time")
                {
                    time = DateTimeOffset.TryParse(
                        xml.ReadElementContentAsString(), CultureInfo.InvariantCulture,
                        DateTimeStyles.AssumeUniversal | DateTimeStyles.AdjustToUniversal, out var t) ? t : null;
                }
                else
                {
                    xml.Skip();
                }
            });

            if (lat is >= -90 and <= 90 && lon is >= -180 and <= 180)
                points.Add(new RawPoint(lat.Value, lon.Value, ele, time));
            else
                _invalid++;
        }

        private string? Name()
        {
            var value = xml.ReadElementContentAsString().Trim();
            if (value.Length == 0) return null;
            if (value.Length <= MaxNameLength) return value;
            var length = char.IsHighSurrogate(value[MaxNameLength - 1]) ? MaxNameLength - 1 : MaxNameLength;
            return value[..length];
        }

        /// <summary>
        /// Calls <paramref name="onChild"/> for each child element of the current element. The callback
        /// must consume the child; this consumes the parent, including its end tag.
        /// </summary>
        private void Children(Action<string> onChild)
        {
            if (xml.IsEmptyElement)
            {
                xml.Read();
                return;
            }
            xml.Read();
            while (xml.NodeType != XmlNodeType.EndElement)
            {
                if (xml.EOF) throw new GpxException(GpxError.InvalidGpx);
                if (xml.NodeType == XmlNodeType.Element) onChild(xml.LocalName);
                else xml.Read();
            }
            xml.Read();
        }

        private static double? Number(string? text) =>
            double.TryParse(text, NumberStyles.Float, CultureInfo.InvariantCulture, out var v) && double.IsFinite(v)
                ? v
                : null;
    }
}
