using System.Text.Json.Serialization;
using YearEndRanch.Game;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddSingleton<GameEngine>();
builder.Services.AddSingleton<StateStore>();
builder.Services.AddHostedService<GameLoop>();
builder.Services.AddSignalR(o =>
{
    o.MaximumReceiveMessageSize = 256 * 1024;
    o.EnableDetailedErrors = builder.Environment.IsDevelopment();
    o.KeepAliveInterval = TimeSpan.FromSeconds(10);
    o.ClientTimeoutInterval = TimeSpan.FromSeconds(40);
}).AddJsonProtocol(o =>
{
    // optional fields are omitted (undefined in TypeScript), not sent as null
    o.PayloadSerializerOptions.DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull;
});

var app = builder.Build();
app.Services.GetRequiredService<StateStore>(); // load App_Data/state.json before the first connection

app.UseDefaultFiles();
app.UseStaticFiles(new StaticFileOptions
{
    OnPrepareResponse = ctx =>
    {
        // hashed assets can be cached forever; index.html must always be fresh
        var hashed = ctx.Context.Request.Path.StartsWithSegments("/assets");
        ctx.Context.Response.Headers.CacheControl = hashed ? "public, max-age=31536000, immutable" : "no-cache";
    }
});

app.MapHub<GameHub>("/gamehub");
app.MapGet("/api/health", (GameEngine e) => { lock (e.Gate) return Results.Ok(new { ok = true, players = e.Players.Count, online = e.OnlineIds().Count, phase = e.Phase.Kind }); });

// SPA routes (/host, /play, /admin …) all serve index.html
app.MapFallbackToFile("index.html", new StaticFileOptions
{
    OnPrepareResponse = ctx => ctx.Context.Response.Headers.CacheControl = "no-cache"
});

app.Run();
