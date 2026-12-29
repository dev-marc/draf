using System.Net;

namespace Draf.Api;

/// <summary>What to answer. Errors are codes: the app has the texts.</summary>
public sealed record Answer(HttpStatusCode Status, string? Error = null, BinaryData? Content = null, object? Json = null);
