using System.Collections.Concurrent;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.SignalR;

namespace YearEndRanch.Game;

/// <summary>SignalR hub at /gamehub. Every engine call is serialized through engine.Gate.</summary>
public sealed class GameHub(GameEngine engine, IConfiguration cfg, ILogger<GameHub> log) : Hub
{
    // PIN brute-force guard: 5 wrong tries per client IP → locked for 60 s
    static readonly ConcurrentDictionary<string, (int Fails, long Until)> PinGuard = new();

    string Role
    {
        get
        {
            var r = Context.GetHttpContext()?.Request.Query["role"].ToString();
            return r is "host" or "admin" ? r : "player";
        }
    }

    public override async Task OnConnectedAsync()
    {
        var role = Role;
        lock (engine.Gate) engine.Connect(Context.ConnectionId, role);
        if (role == "host") await Groups.AddToGroupAsync(Context.ConnectionId, "host");
        await base.OnConnectedAsync();
    }

    public override Task OnDisconnectedAsync(Exception? exception)
    {
        lock (engine.Gate) engine.Disconnect(Context.ConnectionId);
        return base.OnDisconnectedAsync(exception);
    }

    public object Hello()
    {
        lock (engine.Gate) return engine.Snapshot(Role == "player" ? "player" : "host");
    }

    public object Register(string empNo, string nickname)
    {
        lock (engine.Gate) return engine.Register(empNo, nickname);
    }

    public async Task<object> Resume(string token)
    {
        string? id;
        object? snap = null, self = null;
        lock (engine.Gate)
        {
            id = engine.Resume(Context.ConnectionId, token);
            if (id != null) { snap = engine.Snapshot("player"); self = engine.Self(id); }
        }
        if (id == null) return new { ok = false, error = "invalid-token" };
        await Groups.AddToGroupAsync(Context.ConnectionId, "players");
        await Groups.AddToGroupAsync(Context.ConnectionId, "p:" + id);
        return new { ok = true, snapshot = snap, self };
    }

    public CommandResult SubmitCount(int value) { lock (engine.Gate) return engine.SubmitCount(Context.ConnectionId, value); }
    public CommandResult AnswerQuiz(int index, int choice) { lock (engine.Gate) return engine.AnswerQuiz(Context.ConnectionId, index, choice); }
    public CommandResult SendTaps(string game, long batchSeq, int delta) { lock (engine.Gate) return engine.SendTaps(Context.ConnectionId, game, batchSeq, delta); }
    public void WolfHold(bool holding, long clientTs) { lock (engine.Gate) engine.WolfHold(Context.ConnectionId, holding); }
    public CommandResult AnswerHerd(int index, int choice) { lock (engine.Gate) return engine.AnswerHerd(Context.ConnectionId, index, choice); }
    public CommandResult SubmitFlash(int round, int ms) { lock (engine.Gate) return engine.SubmitFlash(Context.ConnectionId, round, ms); }
    public CommandResult SubmitIcecream(int piece, int from, int[] beads, int flavor, int status) { lock (engine.Gate) return engine.SubmitIcecream(Context.ConnectionId, piece, from, beads, flavor, status); }
    public CommandResult SubmitCircle(double[] points) { lock (engine.Gate) return engine.SubmitCircle(Context.ConnectionId, points); }

    public async Task<object> AdminLogin(string pin)
    {
        var ip = Context.GetHttpContext()?.Connection.RemoteIpAddress?.ToString() ?? "?";
        var now = GameEngine.Now;
        var g = PinGuard.GetValueOrDefault(ip);
        if (now < g.Until) return new { ok = false, error = "錯誤太多次，請稍後再試", lockedUntil = g.Until };
        var expected = cfg["Game:AdminPin"] is { Length: > 0 } p ? p : "2027";
        var match = CryptographicOperations.FixedTimeEquals(SHA256.HashData(Encoding.UTF8.GetBytes(pin ?? "")), SHA256.HashData(Encoding.UTF8.GetBytes(expected)));
        if (!match)
        {
            var fails = g.Fails + 1;
            PinGuard[ip] = fails >= 5 ? (0, now + 60_000) : (fails, 0);
            log.LogWarning("Wrong admin PIN from {Ip}", ip);
            return new { ok = false, error = "PIN 碼不正確" };
        }
        PinGuard.TryRemove(ip, out _);
        lock (engine.Gate) engine.AdminLogin(Context.ConnectionId);
        await Groups.AddToGroupAsync(Context.ConnectionId, "admin");
        return new { ok = true };
    }

    public CommandResult AdminCommand(JsonElement cmd)
    {
        lock (engine.Gate)
        {
            if (!engine.IsAdmin(Context.ConnectionId)) return CommandResult.Fail("請先登入後台");
            try { return engine.Command(cmd); }
            catch (Exception ex)
            {
                log.LogError(ex, "Admin command failed");
                return CommandResult.Fail("執行失敗：" + ex.Message);
            }
        }
    }
}
