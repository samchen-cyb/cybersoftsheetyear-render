namespace YearEndRanch.Game;

// Ice-cream tower, circle drawing and the magic duel (same rules as ClientApp/src/services/gameEngine.ts).
public sealed partial class GameEngine
{
    // ice-cream tower (same numbers as ICE_* in ClientApp/src/services/IGameClient.ts)
    const int IceCatch = 70, IceRim = 55, IceMinGapMs = 550, IceMaxScoops = 80;
    const long IceMs = 30_000;
    const double DuelPush = 3;      // beam sensitivity: 3 × relative lead in taps per member
    public static readonly string[] DuelTeams = ["金羊學院", "藍月學院"];
    static int DuelTeamOf(int tagNo) => tagNo % 2 == 1 ? 0 : 1;

    sealed class IceG
    {
        public long StartAt, EndsAt;
        /// <summary>each player's tower and when it reached its current height (ties go to whoever got there first)</summary>
        public Dictionary<string, (int[] Offs, long At)> Stack = new(); public Dictionary<string, int> Peak = new();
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

    /// <summary>
    /// Index of the first scoop that slides off, or -1 when the tower stands (port of iceTopple in IGameClient.ts).
    /// Level k holds when the centre of mass of scoops k.. stays within ±50 of the scoop below (the cone rim: ±IceRim).
    /// </summary>
    public static int IceTopple(int[] offs)
    {
        var n = offs.Length;
        var x = new double[n];
        double acc = 0;
        for (var i = 0; i < n; i++) { acc += offs[i]; x[i] = acc; }
        var suf = new double[n + 1];
        for (var i = n - 1; i >= 0; i--) suf[i] = suf[i + 1] + x[i];
        for (var k = 0; k < n; k++)
        {
            var com = suf[k] / (n - k);
            var support = k == 0 ? 0 : x[k - 1];
            var half = k == 0 ? IceRim : 50;
            if (Math.Abs(com - support) > half) return k;
        }
        return -1;
    }

    // ═══════════════════════ player input ═══════════════════════
    public CommandResult SubmitIcecream(string connId, int[]? stack)
    {
        var id = PlayerOf(connId);
        if (id == null) return CommandResult.Fail("請先進場");
        if (_g is not IceG g || Phase.Kind != "playing") return CommandResult.Fail("現在不能疊冰淇淋");
        if (stack == null || stack.Length > IceMaxScoops || stack.Any(d => Math.Abs(d) > IceCatch)) return CommandResult.Fail("冰淇淋塔格式不正確");
        var now = Now;
        // the machine can't drop scoops faster than one per IceMinGapMs
        if (stack.Length > (now - g.StartAt) / IceMinGapMs + 1) return CommandResult.Fail("疊太快了");
        if (IceTopple(stack) >= 0) return CommandResult.Fail("這座塔站不穩");
        var at = g.Stack.TryGetValue(id, out var prev) && prev.Offs.Length == stack.Length ? prev.At : now;
        g.Stack[id] = (stack, at);
        g.Peak[id] = Math.Max(g.Peak.GetValueOrDefault(id), stack.Length);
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
    bool StartFun(string game, long now, HashSet<string> online)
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
        return StartParty(game, now);
    }

    void TickFun(long now, int online)
    {
        switch (_g)
        {
            case IceG g when now >= g.EndsAt: EndGame(); break;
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
                Award(ids, g.Stack.Keys.ToList(), g.Mine);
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
    /// <summary>Tallest tower first; same height → whoever reached it first.</summary>
    List<string> IceOrder(IceG g) =>
        g.Stack.Where(kv => kv.Value.Offs.Length > 0).OrderByDescending(kv => kv.Value.Offs.Length).ThenBy(kv => kv.Value.At).Select(kv => kv.Key).ToList();

    List<RankRow> IceTop(IceG g) => Rows(IceOrder(g), id => g.Stack[id].Offs.Length,
        id => g.Peak.GetValueOrDefault(id) > g.Stack[id].Offs.Length ? $"最高曾疊到 {g.Peak[id]} 球" : null,
        id => g.Stack[id].Offs);

    int IceHighest(IceG g) => g.Stack.Count == 0 ? 0 : g.Stack.Values.Max(v => v.Offs.Length);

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
        IceG g => new { game = "icecream", sub = "running", endsAt = g.EndsAt, top10 = IceTop(g), players = g.Stack.Count, highest = IceHighest(g) },
        CircleG g => new { game = "circle", sub = "running", endsAt = g.EndsAt, top10 = CircleTop(g), best = view == "host" ? CircleBest(g) : new List<object>(), attempts = g.Attempts },
        DuelG g => new { game = "duel", sub = "running", endsAt = g.EndsAt, pos = g.Pos, teams = DuelTeamsView(g), mvp = DuelMvp(g, 5) },
        _ => GameStateParty(view),
    };

    object? LiveFun() => _g switch
    {
        IceG g => new { game = "icecream", top10 = IceTop(g), players = g.Stack.Count, highest = IceHighest(g) },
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
                var stack = g.Stack.TryGetValue(id, out var st) ? st.Offs : [];
                return new { game = "icecream", height = stack.Length, stack,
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
