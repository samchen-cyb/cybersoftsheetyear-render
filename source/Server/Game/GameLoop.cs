using System.Text.Json;
using Microsoft.AspNetCore.SignalR;

namespace YearEndRanch.Game;

/// <summary>Ticks the engine every 100 ms, pushes queued messages and saves state every 2 s.</summary>
public sealed class GameLoop(GameEngine engine, IHubContext<GameHub> hub, StateStore store, ILogger<GameLoop> log) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken ct)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromMilliseconds(100));
        var lastSave = DateTime.UtcNow;
        while (await timer.WaitForNextTickAsync(ct))
        {
            try
            {
                List<OutMsg> msgs;
                lock (engine.Gate) msgs = engine.Tick();
                if (msgs.Count > 0)
                    await Task.WhenAll(msgs.Select(m => hub.Clients.Group(m.Group).SendAsync(m.Method, m.Payload, ct)));
                if ((DateTime.UtcNow - lastSave).TotalSeconds >= 2)
                {
                    lastSave = DateTime.UtcNow;
                    store.SaveIfDirty();
                }
            }
            catch (OperationCanceledException) when (ct.IsCancellationRequested) { }
            catch (Exception ex) { log.LogError(ex, "Game loop error"); }
        }
    }

    public override async Task StopAsync(CancellationToken ct)
    {
        await base.StopAsync(ct);
        store.SaveIfDirty(force: true);
    }
}

/// <summary>JSON snapshot in App_Data so an IIS recycle or reboot keeps players, scores and winners.</summary>
public sealed class StateStore
{
    readonly GameEngine _engine;
    readonly ILogger<StateStore> _log;
    readonly string _path;
    public static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { WriteIndented = true };

    public StateStore(GameEngine engine, IConfiguration cfg, IWebHostEnvironment env, ILogger<StateStore> log)
    {
        _engine = engine; _log = log;
        var dir = cfg["Game:DataDir"] is { Length: > 0 } d ? d : Path.Combine(env.ContentRootPath, "App_Data");
        Directory.CreateDirectory(dir);
        _path = Path.Combine(dir, "state.json");
        try
        {
            if (File.Exists(_path))
            {
                var s = JsonSerializer.Deserialize<SavedState>(File.ReadAllText(_path), Json);
                if (s != null) { lock (engine.Gate) engine.Load(s); _log.LogInformation("Loaded {N} players from {Path}", s.Players.Count, _path); }
            }
        }
        catch (Exception ex) { _log.LogError(ex, "Could not load {Path}; starting fresh", _path); }
    }

    public void SaveIfDirty(bool force = false)
    {
        string json;
        lock (_engine.Gate)
        {
            if (!_engine.SaveDirty && !force) return;
            _engine.SaveDirty = false;
            json = JsonSerializer.Serialize(_engine.Save(), Json);
        }
        try
        {
            var tmp = _path + ".tmp";
            File.WriteAllText(tmp, json);
            File.Move(tmp, _path, true);
        }
        catch (Exception ex)
        {
            _log.LogError(ex, "Could not save {Path} — check App_Data write permission", _path);
            lock (_engine.Gate) _engine.SaveDirty = true;
        }
    }
}
