using System.Security.Cryptography;

namespace YearEndRanch.Game;

/// <summary>
/// Authoritative game engine (same rules as ClientApp/src/services/gameEngine.ts).
/// Not thread-safe by itself: every call goes through <see cref="Gate"/>.
/// </summary>
public sealed partial class GameEngine
{
    public readonly object Gate = new();

    const long CountdownMs = 3200;
    const long WolfGraceMs = 600;
    /// <summary>race in tap mode: two thumbs manage ~12–14 taps/s, so the anti-autoclicker cap sits above that</summary>
    const double RaceTapRate = 16;
    static readonly Dictionary<int, long> CrossMs = new() { [1] = 3400, [2] = 2500, [3] = 1800 };
    /// <summary>first jump: 0.55 × the slowest crossing (1870 ms) plus a beat, so no sheep appears mid-field</summary>
    const long FlockLeadMs = 2400;
    static int RankPoints(int r) => r switch { 1 => 100, 2 => 80, 3 => 60, <= 10 => 40, _ => 10 };
    public static long Now => DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();

    sealed class Conn { public string Role = "player"; public string? PlayerId; public bool Admin; }

    // ── persistent state ──
    public readonly Dictionary<string, PlayerRecord> Players = new();
    readonly Dictionary<string, string> _byToken = new();
    readonly Dictionary<string, string> _byEmp = new(StringComparer.OrdinalIgnoreCase);
    int _tagSeq;
    public string RoomCode = "Y" + RandomNumberGenerator.GetInt32(1000, 10000);
    public Phase Phase = Phase.Lobby();
    HashSet<string> _completed = new();       // stage ids already played
    List<Stage> _stages = Stage.Defaults();
    string? _current;                          // stage id the phase belongs to
    public HashSet<string> Finalists = new();
    List<LotteryWin> _winners = new();
    public List<QuizQuestion> Quiz = DefaultQuiz.Create();
    GameOptions _options = new();
    LotteryConfig _lottery = new();
    Dictionary<string, int> _prevRanks = new();

    // ── runtime ──
    readonly Dictionary<string, Conn> _conns = new();
    object? _g; // CountG | QuizG | RaceG | ShearG | WolfG | LotteryG
    readonly Dictionary<string, int> _roundPoints = new();
    long _seq;

    // dirty flags
    bool _dSnap = true, _dLive, _dAdmin = true, _dSelfAll, _dSelfLive;
    public bool SaveDirty = true;
    readonly HashSet<string> _dSelf = new();
    readonly List<PlayerTag> _joined = new();
    readonly List<PlayerTag> _caughtBuf = new();
    readonly List<OutMsg> _kicks = new();
    long _lastLive, _lastSelfLive, _lastAdmin, _lastJoin;

    // ═══════════════════════ connections ═══════════════════════
    public void Connect(string connId, string role) { _conns[connId] = new Conn { Role = role }; _dAdmin = true; }

    public void Disconnect(string connId)
    {
        if (_conns.Remove(connId, out var c) && c.PlayerId != null)
        {
            ReleaseHold(c.PlayerId);
            _dSnap = _dAdmin = true;
        }
    }

    public HashSet<string> OnlineIds()
    {
        var s = new HashSet<string>();
        foreach (var c in _conns.Values) if (c.PlayerId != null) s.Add(c.PlayerId);
        return s;
    }

    public string? PlayerOf(string connId) => _conns.TryGetValue(connId, out var c) ? c.PlayerId : null;
    public string RoleOf(string connId) => _conns.TryGetValue(connId, out var c) ? c.Role : "player";

    // ═══════════════════════ player API ═══════════════════════
    public object Register(string? empNo, string? nickname)
    {
        empNo = (empNo ?? "").Trim().ToUpperInvariant();
        nickname = (nickname ?? "").Trim();
        if (empNo.Length is < 1 or > 20 || empNo.Any(char.IsWhiteSpace)) return new { ok = false, error = "請輸入員工編號（不能有空白）" };
        if (nickname.Length is < 1 or > 12) return new { ok = false, error = "暱稱請在 1～12 個字之間" };
        if (_byEmp.ContainsKey(empNo)) return new { ok = false, error = "這個員工編號已經進場了。換手機請找工作人員解除綁定" };
        var n = ++_tagSeq;
        var tag = new PlayerTag(Rid(10), nickname, empNo, n, (n - 1) % 8 + 1);
        var rec = new PlayerRecord { Tag = tag, Token = Rid(24), JoinedAt = Now };
        Players[tag.Id] = rec;
        _byToken[rec.Token] = tag.Id;
        _byEmp[empNo] = tag.Id;
        _joined.Add(tag);
        _dSnap = _dAdmin = SaveDirty = true;
        return new { ok = true, playerId = tag.Id, token = rec.Token };
    }

    /// <summary>Binds a connection to a player. Returns the player id or null for an unknown token.</summary>
    public string? Resume(string connId, string? token)
    {
        if (token == null || !_byToken.TryGetValue(token, out var id)) return null;
        if (!_conns.TryGetValue(connId, out var c)) _conns[connId] = c = new Conn();
        c.PlayerId = id;
        _dSnap = _dAdmin = true;
        return id;
    }

    public CommandResult SubmitCount(string connId, int v)
    {
        var id = PlayerOf(connId);
        if (id == null) return CommandResult.Fail("請先進場");
        if (_g is not CountG g || g.Sub != "answer") return CommandResult.Fail("現在不能作答");
        if (v is < 0 or > 999) return CommandResult.Fail("請輸入 0～999");
        if (!g.Guesses.TryAdd(id, (v, Now))) return CommandResult.Fail("已經送出過了");
        _dSelf.Add(id); _dLive = true;
        return CommandResult.Success;
    }

    public CommandResult AnswerQuiz(string connId, int index, int c)
    {
        var id = PlayerOf(connId);
        if (id == null) return CommandResult.Fail("請先進場");
        if (_g is not QuizG g || g.Sub != "question" || g.Index != index) return CommandResult.Fail("這題已經結束了");
        if (c is < 0 or > 3) return CommandResult.Fail("選項不正確");
        if (!g.Answers.TryAdd(id, (c, Now - g.QStart))) return CommandResult.Fail("已經作答過了");
        g.Dist[c]++;
        _dSelf.Add(id); _dLive = true;
        return CommandResult.Success;
    }

    public CommandResult SendTaps(string connId, string game, long batchSeq, int delta)
    {
        var id = PlayerOf(connId);
        if (id == null || Phase.Kind != "playing" || delta <= 0) return CommandResult.Success; // late packets are harmless
        TapG? g = _g as TapG;
        if (g == null || g.Game != game) return CommandResult.Success;
        if (g.Seqs.TryGetValue(id, out var last) && batchSeq <= last) return CommandResult.Success; // duplicate resend
        g.Seqs[id] = batchSeq;
        g.Raw[id] = g.Raw.GetValueOrDefault(id) + Math.Min(delta, 60);
        Credit(g, id, Now);
        return CommandResult.Success;
    }

    /// <summary>
    /// Lets a player's reported taps through, up to the speed cap. Taps over the cap are kept, not dropped,
    /// and get through as the cap rises (see SettleTaps), so a fast tapper's phone and the stage agree.
    /// </summary>
    void Credit(TapG g, string id, long now)
    {
        var elapsed = Math.Max(0, (now - g.StartAt) / 1000.0);
        var cap = (int)(elapsed * g.Rate) + 5;
        var cur = g.Counts.GetValueOrDefault(id);
        var next = Math.Min(g.Raw.GetValueOrDefault(id), cap);
        if (g is RaceG r) next = Math.Min(next, r.Goal);
        if (next <= cur) return;
        g.Counts[id] = next;
        if (g is RaceG rg && next >= rg.Goal && !rg.Order.Contains(id)) rg.Order.Add(id);
        if (g is ShearG sg) sg.Total += next - cur;
        if (g is DuelG dg) DuelTaps(dg, id, next - cur);
        _dLive = _dSelfLive = true;
    }

    /// <summary>Every tick: credit taps that were held back by the cap.</summary>
    void SettleTaps(TapG g, long now)
    {
        List<string>? due = null;
        foreach (var (id, raw) in g.Raw) if (raw > g.Counts.GetValueOrDefault(id)) (due ??= new()).Add(id);
        if (due != null) foreach (var id in due) Credit(g, id, now);
    }

    public void WolfHold(string connId, bool holding)
    {
        var id = PlayerOf(connId);
        if (id == null || _g is not WolfG g || Phase.Kind != "playing" || !g.Alive.Contains(id)) return;
        var now = Now;
        if (holding)
        {
            if (g.Since.ContainsKey(id)) return;
            if (g.Sub == "red" && now - g.LightStart > WolfGraceMs) { WolfCatch(g, id, "moved-on-red"); return; }
            g.Since[id] = g.Sub == "red" ? g.LightEndsAt : now;
        }
        else
        {
            Accrue(g, id, now);
            g.Since.Remove(id);
        }
    }

    void ReleaseHold(string id)
    {
        if (_g is WolfG g && g.Since.ContainsKey(id)) { Accrue(g, id, Now); g.Since.Remove(id); }
    }

    void Accrue(WolfG g, string id, long now)
    {
        if (!g.Since.TryGetValue(id, out var since) || g.Sub == "red") return;
        var dt = Math.Max(0, now - since) / 1000.0;
        if (dt <= 0) return;
        g.Pos[id] = g.Pos.GetValueOrDefault(id) + dt;
        g.Moved.Add(id);
        g.Since[id] = now;
        _dSelfLive = _dLive = true;
    }

    // ═══════════════════════ admin API ═══════════════════════
    public void AdminLogin(string connId)
    {
        if (!_conns.TryGetValue(connId, out var c)) _conns[connId] = c = new Conn { Role = "admin" };
        c.Admin = true;
        _dAdmin = true;
        _lastAdmin = 0;
    }

    public bool IsAdmin(string connId) => _conns.TryGetValue(connId, out var c) && c.Admin;

    static string Rid(int n)
    {
        const string alphabet = "abcdefghijkmnpqrstuvwxyz23456789";
        var b = RandomNumberGenerator.GetBytes(n);
        return string.Concat(b.Select(x => alphabet[x % 32]));
    }
}
