using System.Text.Json.Nodes;

namespace bff.Services;

public interface IWorldApiClient
{
    Task<JsonObject> GetAsync(string href, CancellationToken cancellationToken);
}
