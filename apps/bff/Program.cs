using bff.Cache;
using bff.Options;
using bff.Services;
using Microsoft.AspNetCore.Diagnostics;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddCors(options =>
{
    options.AddPolicy("web", policy =>
    {
        policy
            .AllowAnyHeader()
            .AllowAnyMethod()
            .SetIsOriginAllowed(origin =>
            {
                if (!Uri.TryCreate(origin, UriKind.Absolute, out var uri))
                {
                    return false;
                }

                return uri.Host is "localhost" or "127.0.0.1";
            });
    });
});

builder.Services.Configure<UpstreamApiOptions>(builder.Configuration.GetSection(UpstreamApiOptions.SectionName));
builder.Services.AddSingleton<IApiCache, NullApiCache>();

builder.Services
    .AddHttpClient<IWorldApiClient, WorldApiClient>()
    .SetHandlerLifetime(TimeSpan.FromMinutes(5))
    .AddStandardResilienceHandler(options =>
    {
        options.TotalRequestTimeout.Timeout = TimeSpan.FromSeconds(12);
        options.Retry.MaxRetryAttempts = 2;
    });

var app = builder.Build();

app.UseCors("web");
app.UseExceptionHandler(errorApp =>
{
    errorApp.Run(async context =>
    {
        var exception = context.Features.Get<IExceptionHandlerFeature>()?.Error;

        if (exception is UpstreamApiException upstreamError)
        {
            context.Response.StatusCode = (int)upstreamError.StatusCode;
            context.Response.ContentType = "application/problem+json";

            await context.Response.WriteAsJsonAsync(new
            {
                type = "https://httpstatuses.com/" + (int)upstreamError.StatusCode,
                title = upstreamError.Message,
                detail = upstreamError.Detail,
                status = (int)upstreamError.StatusCode,
                traceId = context.TraceIdentifier
            });

            return;
        }

        context.Response.StatusCode = StatusCodes.Status500InternalServerError;
        context.Response.ContentType = "application/problem+json";

        await context.Response.WriteAsJsonAsync(new
        {
            type = "https://httpstatuses.com/500",
            title = "Unhandled server error",
            detail = exception?.Message,
            status = 500,
            traceId = context.TraceIdentifier
        });
    });
});

app.MapGet("/api/health", () => Results.Ok(new { status = "ok", timestamp = DateTimeOffset.UtcNow }));

app.MapGet("/api/world", async (IWorldApiClient client, CancellationToken cancellationToken) =>
{
    var payload = await client.GetAsync("/", cancellationToken);
    return Results.Ok(payload);
});

app.MapGet("/api/follow", async (string href, IWorldApiClient client, CancellationToken cancellationToken) =>
{
    var payload = await client.GetAsync(href, cancellationToken);
    return Results.Ok(payload);
});

app.MapGet("/api/preview", async (string href, IWorldApiClient client, CancellationToken cancellationToken) =>
{
    var payload = await client.GetAsync(href, cancellationToken);
    return Results.Ok(payload);
});

app.MapGet("/api/localization", async (string href, IWorldApiClient client, CancellationToken cancellationToken) =>
{
    var payload = await client.GetAsync(href, cancellationToken);
    return Results.Ok(payload);
});

app.MapGet("/api/resource", async (string href, IWorldApiClient client, CancellationToken cancellationToken) =>
{
    var payload = await client.GetAsync(href, cancellationToken);
    return Results.Ok(payload);
});

app.MapGet("/", () => Results.Redirect("/api/health"));

app.Run();
