using System.Net;
using System.Text.Json.Nodes;
using bff.Cache;
using bff.Options;
using Microsoft.Extensions.Options;

namespace bff.Services;

public sealed class WorldApiClient(
    HttpClient httpClient,
    IOptions<UpstreamApiOptions> optionsAccessor,
    IApiCache cache,
    ILogger<WorldApiClient> logger) : IWorldApiClient
{
    private readonly UpstreamApiOptions _options = optionsAccessor.Value;

    public async Task<JsonObject> GetAsync(string href, CancellationToken cancellationToken)
    {
        var normalizedHref = NormalizeHref(href);
        var cacheKey = $"GET:{normalizedHref}";

        return await cache.GetOrCreateAsync(cacheKey, async token =>
        {
            var request = new HttpRequestMessage(HttpMethod.Get, BuildAbsoluteUri(normalizedHref));
            request.Headers.Accept.ParseAdd("application/json");

            using var response = await httpClient.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, token);
            var payload = await response.Content.ReadAsStringAsync(token);

            if (!response.IsSuccessStatusCode)
            {
                logger.LogWarning("Upstream request failed ({StatusCode}) for href {Href}", (int)response.StatusCode, normalizedHref);
                throw new UpstreamApiException(
                    statusCode: response.StatusCode,
                    title: $"Upstream request failed for '{normalizedHref}'",
                    detail: payload);
            }

            var node = JsonNode.Parse(payload) as JsonObject;
            if (node is null)
            {
                throw new UpstreamApiException(
                    statusCode: HttpStatusCode.BadGateway,
                    title: "Invalid upstream payload",
                    detail: $"Expected a JSON object for '{normalizedHref}'.");
            }

            return node;
        }, cancellationToken);
    }

    private Uri BuildAbsoluteUri(string href)
    {
        if (!Uri.TryCreate(_options.BaseUrl, UriKind.Absolute, out var baseUri))
        {
            throw new InvalidOperationException("Invalid UpstreamApi:BaseUrl configuration.");
        }

        return new Uri(baseUri, href);
    }

    private static string NormalizeHref(string href)
    {
        if (string.IsNullOrWhiteSpace(href))
        {
            throw new ArgumentException("href is required.", nameof(href));
        }

        var value = href.Trim();
        if (!value.StartsWith('/'))
        {
            value = "/" + value;
        }

        return value;
    }
}

public sealed class UpstreamApiException(HttpStatusCode statusCode, string title, string? detail)
    : Exception(title)
{
    public HttpStatusCode StatusCode { get; } = statusCode;

    public string? Detail { get; } = detail;
}
