namespace YearEndRanch.Game;

// Ice-cream tower, circle drawing and the magic duel (same rules as ClientApp/src/services/gameEngine.ts).
public sealed partial class GameEngine
{
    // soft-serve swirl (same numbers as ICE_* in ClientApp/src/services/IGameClient.ts)
    const int IceRope = 22, IceRingH = 18, IceRim = 62, IceAspect = 4, IceFlow = 70, IceMaxRings = 60;
    const long IceMs = 30_000;
    const double DuelPush = 3;      // beam sensitivity: 3 × relative lead in taps per member
    public static readonly string[] DuelTeams = ["金羊學院", "藍月學院"];
    static int DuelTeamOf(int tagNo) => tagNo % 2 == 1 ? 0 : 1;

    sealed class IceG
    {
        public long StartAt, EndsAt;
        /// <summary>each player's swirl, when it reached its current height (ties go to whoever got there first), and whether it fell</summary>
        public Dictionary<string, (int[] Rings, long At, bool Fallen)> Swirls = new();
        public Dictionary<string, (int Rank, int Pts)> Mine = new();
    }
    sealed class CircleG
    {
        public long StartAt, EndsAt; public int Attempts;
        public Dictionary<string, (double Score, int[] Points, long At)> Best = new();
        public Dictionary<string, double> Last = new(); public Dictionary<string, int> Tries = new();
        public Dictionary<string, (int Rank, int Pts)> Mine = new();
    }
    sealed class DuelG : TapG
    {
        public override string Game => "duel";
        public Dictionary<string, int> Team = new(); public int[] Members = new int[2]; public int[] Taps = new int[2];
        public double Pos; public int? Winner; // 0, 1, or -1 for a draw
    }

    /// <summary>rope a ring of width w needs: most of one pass across (the rope stretches a little), at least a small coil</summary>
    static double IceRopeFor(int w) => Math.Max(0.8 * (w - IceRope), IceRope * 1.2);

    /// <summary>
    /// Whether a swirl ([c0, w0, c1, w1, …]) stands (port of iceStands in IGameClient.ts): the rings above any
    /// level must not lean past its edge (the cone rim for the bottom ring), and a level carries at most
    /// IceAspect × its width of swirl above it.
    /// </summary>
    public static bool IceStands(int[] r)
    {
        var n = r.Length / 2;
        var sw = new double[n + 1]; var swc = new double[n + 1];
        for (var i = n - 1; i >= 0; i--) { sw[i] = sw[i + 1] + r[2 * i + 1]; swc[i] = swc[i + 1] + (double)r[2 * i + 1] * r[2 * i]; }
        for (var k = -1; k < n - 1; k++)
        {
            var com = swc[k + 1] / sw[k + 1];
            double c = k < 0 ? 0 : r[2 * k], half = k < 0 ? IceRim : r[2 * k + 1] / 2.0;
            if (Math.Abs(com - c) > half) return false;
            if (k >= 0 && (n - 1 - k) * IceRingH > IceAspect * r[2 * k + 1]) return false;
        }
        return true;
    }

    /// <summary>Why a reported swirl can't be real, or null.</summary>
    static string? IceInvalid(int[]? r, long elapsedMs)
    {
        if (r == null || r.Length % 2 != 0 || r.Length / 2 > IceMaxRings) return "冰淇淋格式不正確";
        double rope = 0;
        for (var i = 0; i < r.Length / 2; i++)
        {
            int c = r[2 * i], w = r[2 * i + 1];
            double supC = i > 0 ? r[2 * i - 2] : 0, supHalf = i > 0 ? r[2 * i - 1] / 2.0 : IceRim;
            // the rope only lands on what is below it, so a ring sits over its support
            if (w < IceRope || w > 2 * supHalf + 2 * IceRope || Math.Abs(c - supC) > supHalf + IceRope / 2.0) return "冰淇淋格式不正確";
            rope += IceRopeFor(w);
        }
        if (rope > IceFlow * (elapsedMs / 1000.0) * 1.1 + 60) return "擠太快了";
        if (!IceStands(r)) return "這一圈站不穩";
        return null;
    }

    // ═══════════════════════ player input ═══════════════════════
    public CommandResult SubmitIcecream(string connId, int[]? rings, bool fallen)
    {
        var id = PlayerOf(connId);
        if (id == null) return CommandResult.Fail("請先進場");
        if (_g is not IceG g || Phase.Kind != "playing") return CommandResult.Fail("現在不能擠冰淇淋");
        var has = g.Swirls.TryGetValue(id, out var prev);
        if (has && prev.Fallen) return CommandResult.Fail("已經倒了");
        var now = Now;
        var bad = IceInvalid(rings, now - g.StartAt);
        if (bad != null) return CommandResult.Fail(bad);
        // a swirl only grows; when it falls the phone sends the last standing swirl
        if (has && rings!.Length < prev.Rings.Length) return CommandResult.Fail("冰淇淋格式不正確");
        g.Swirls[id] = (rings!, has && prev.Rings.Length == rings!.Length ? prev.At : now, fallen);
        _dSelf.Add(id); _dLive = true;
        return CommandResult.Success;
    }

    public CommandResult SubmitCircle(string connId, double[]? points)
    {
        var id = PlayerOf(connId);
        if (id == null) return CommandResult.Fail("請先進場");
        if (_g is not CircleG g || Phase.Kind != "playing") return CommandResult.Fail("現在不能畫");
        if (points == null || points.Length is < 32 or > 256 || points.Length % 2 != 0
            || points.Any(v => double.IsNaN(v) || v < -500 || v > 1500)) return CommandResult.Fail("筆跡格式不正確");
        var tries = g.Tries.GetValueOrDefault(id) + 1;
        if (tries > 40) return CommandResult.Fail("嘗試次數太多了");
        g.Tries[id] = tries; g.Attempts++;
        var score = CircleScore.Score(points);
        g.Last[id] = score;
        if (!g.Best.TryGetValue(id, out var best) || score > best.Score)
            g.Best[id] = (score, points.Select(v => (int)Math.Round(v)).ToArray(), Now);
        _dSelf.Add(id); _dLive = true;
        return CommandResult.Success;
    }

    void DuelTaps(DuelG g, string id, int n)
    {
        if (!g.Team.TryGetValue(id, out var t)) // joined after the start: enlist on the first tap
        {
            t = DuelTeamOf(Players[id].Tag.TagNo);
            g.Team[id] = t; g.Members[t]++;
        }
        g.Taps[t] += n;
        double Avg(int k) => g.Taps[k] / (double)Math.Max(1, g.Members[k]);
        // relative lead, damped at the very start so the first few taps don't fling the beam
        g.Pos = Math.Clamp(DuelPush * (Avg(0) - Avg(1)) / (Avg(0) + Avg(1) + 20), -1, 1);
    }

    // ═══════════════════════ lifecycle hooks ═══════════════════════
    bool StartFun(string game, long now, HashSet<string> online, bool trial)
    {
        switch (game)
        {
            case "icecream":
                _g = new IceG { StartAt = now, EndsAt = now + IceMs };
                return true;
            case "circle":
                _g = new CircleG { StartAt = now, EndsAt = now + 30_000 };
                return true;
            case "duel":
            {
                var d = new DuelG { StartAt = now, EndsAt = now + 25_000, Rate = 15 };
                foreach (var id in online)
                {
                    if (!Players.TryGetValue(id, out var r)) continue;
                    var t = DuelTeamOf(r.Tag.TagNo);
                    d.Team[id] = t; d.Members[t]++;
                }
                _g = d;
                return true;
            }
        }
        return StartParty(game, now, trial);
    }

    void TickFun(long now, int online)
    {
        switch (_g)
        {
            // everyone's swirl fell: no need to wait out the clock
            case IceG g when now >= g.EndsAt || (IceFallen(g) is var f && f > 0 && f >= online): EndGame(); break;
            case CircleG g when now >= g.EndsAt: EndGame(); break;
            case DuelG g when now >= g.EndsAt || Math.Abs(g.Pos) >= 1: EndGame(); break;
            default: TickParty(now, online); break;
        }
    }

    List<RankRow>? EndFun()
    {
        switch (_g)
        {
            case IceG g:
            {
                var ids = IceOrder(g);
                Award(ids, g.Swirls.Keys.ToList(), g.Mine);
                return IceTop(g);
            }
            case CircleG g:
            {
                var ids = CircleOrder(g);
                Award(ids.Where(id => g.Best[id].Score > 0).ToList(), ids, g.Mine);
                return CircleTop(g, art: true);
            }
            case DuelG g:
            {
                g.Winner = g.Pos > 0 ? 0 : g.Pos < 0 ? 1 : -1;
                g.Mine.Clear();
                foreach (var (id, c) in g.Counts)
                {
                    if (c <= 0) continue;
                    var pts = g.Winner == -1 ? 40 : g.Team.GetValueOrDefault(id) == g.Winner ? 60 : 20;
                    g.Mine[id] = (0, pts); AddPoints(id, pts);
                }
                return DuelMvp(g, 10);
            }
        }
        return EndParty();
    }

    // ═══════════════════════ views ═══════════════════════
    /// <summary>Most rings first; same count → whoever got there first.</summary>
    List<string> IceOrder(IceG g) =>
        g.Swirls.Where(kv => kv.Value.Rings.Length > 0).OrderByDescending(kv => kv.Value.Rings.Length).ThenBy(kv => kv.Value.At).Select(kv => kv.Key).ToList();

    List<RankRow> IceTop(IceG g) => Rows(IceOrder(g), id => g.Swirls[id].Rings.Length / 2,
        id => g.Swirls[id].Fallen ? "倒了" : null, id => g.Swirls[id].Rings);

    int IceHighest(IceG g) => g.Swirls.Count == 0 ? 0 : g.Swirls.Values.Max(v => v.Rings.Length / 2);
    int IceFallen(IceG g) => g.Swirls.Values.Count(v => v.Fallen);

    List<string> CircleOrder(CircleG g) =>
        g.Best.OrderByDescending(kv => kv.Value.Score).ThenBy(kv => kv.Value.At).Select(kv => kv.Key).ToList();

    List<RankRow> CircleTop(CircleG g, bool art = false) => Rows(CircleOrder(g), id => g.Best[id].Score, null, art ? id => g.Best[id].Points : null);

    object CircleBest(CircleG g) => CircleOrder(g).Where(Players.ContainsKey).Take(3)
        .Select(id => new { player = Players[id].Tag, score = g.Best[id].Score, points = g.Best[id].Points }).ToList();

    List<RankRow> DuelMvp(DuelG g, int n) =>
        Rows(g.Counts.Where(kv => kv.Value > 0).OrderByDescending(kv => kv.Value).Select(kv => kv.Key), id => g.Counts[id], id => DuelTeams[g.Team.GetValueOrDefault(id)])
            .Take(n).ToList();

    object DuelTeamsView(DuelG g) => new[] { 0, 1 }.Select(k => new { name = DuelTeams[k], members = g.Members[k], taps = g.Taps[k] }).ToArray();

    object? GameStateFun(string view) => _g switch
    {
        IceG g => new { game = "icecream", sub = "running", swirl = true, endsAt = g.EndsAt, top10 = IceTop(g), players = g.Swirls.Count, fallen = IceFallen(g), highest = IceHighest(g) },
        CircleG g => new { game = "circle", sub = "running", endsAt = g.EndsAt, top10 = CircleTop(g), best = view == "host" ? CircleBest(g) : new List<object>(), attempts = g.Attempts },
        DuelG g => new { game = "duel", sub = "running", endsAt = g.EndsAt, pos = g.Pos, teams = DuelTeamsView(g), mvp = DuelMvp(g, 5) },
        _ => GameStateParty(view),
    };

    object? LiveFun() => _g switch
    {
        IceG g => new { game = "icecream", top10 = IceTop(g), players = g.Swirls.Count, fallen = IceFallen(g), highest = IceHighest(g) },
        CircleG g => new { game = "circle", top10 = CircleTop(g), best = CircleBest(g), attempts = g.Attempts },
        DuelG g => new { game = "duel", pos = g.Pos, taps = g.Taps.ToArray(), mvp = DuelMvp(g, 5) },
        _ => LiveParty(),
    };

    object? SelfFun(string id, PlayerRecord p)
    {
        switch (_g)
        {
            case IceG g:
            {
                var has = g.Mine.TryGetValue(id, out var m);
                var idx = IceOrder(g).IndexOf(id);
                var sw = g.Swirls.TryGetValue(id, out var st) ? st : ([], 0, false);
                return new { game = "icecream", rings = sw.Rings, fallen = sw.Fallen,
                    rank = has && m.Rank > 0 ? m.Rank : idx >= 0 ? idx + 1 : (int?)null, points = has ? m.Pts : (int?)null };
            }
            case CircleG g:
            {
                var has = g.Mine.TryGetValue(id, out var m);
                var idx = CircleOrder(g).IndexOf(id);
                return new { game = "circle", best = g.Best.TryGetValue(id, out var b) ? b.Score : (double?)null,
                    last = g.Last.TryGetValue(id, out var l) ? l : (double?)null, tries = g.Tries.GetValueOrDefault(id),
                    rank = has && m.Rank > 0 ? m.Rank : idx >= 0 ? idx + 1 : (int?)null, points = has ? m.Pts : (int?)null };
            }
            case DuelG g:
            {
                var has = g.Mine.TryGetValue(id, out var m);
                var team = g.Team.TryGetValue(id, out var t) ? t : DuelTeamOf(p.Tag.TagNo);
                return new { game = "duel", team, taps = g.Counts.GetValueOrDefault(id),
                    won = g.Winner is null or -1 ? (bool?)null : g.Winner == team, points = has ? m.Pts : (int?)null };
            }
        }
        return SelfParty(id);
    }
}
