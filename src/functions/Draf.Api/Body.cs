namespace Draf.Api;

public static class Body
{
    /// <summary>Null when it is too large. Stops reading then.</summary>
    public static async Task<BinaryData?> ReadAsync(Stream body, int maxBytes)
    {
        using var content = new MemoryStream();
        var buffer = new byte[81920];
        int count;
        while ((count = await body.ReadAsync(buffer)) > 0)
        {
            if (content.Length + count > maxBytes) return null;
            content.Write(buffer, 0, count);
        }
        return new BinaryData(content.ToArray());
    }
}
