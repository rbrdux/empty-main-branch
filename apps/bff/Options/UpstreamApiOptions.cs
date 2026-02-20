namespace bff.Options;

public sealed class UpstreamApiOptions
{
    public const string SectionName = "UpstreamApi";

    public string BaseUrl { get; init; } = "https://localhost:7066";
}
