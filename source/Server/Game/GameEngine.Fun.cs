namespace YearEndRanch.Game;

// Ice cream, circle drawing and the magic duel (same rules as ClientApp/src/services/gameEngine.ts).
public sealed partial class GameEngine
{
    const double IceMaxRate = 45;   // % per second at full squeeze
    const double DuelPush = 3;      // beam sensitivity: 3 × relative lead in taps per member
    public static readonly string[] DuelTeams = ["金羊學院", "藍月學院"];
    static int DuelTeamOf(int tagNo) => tagNo % 2 == 1 ? 0 : 1;

    sealed class IceG
    {
        public long StartAt, EndsAt; public int Target;
        public Dictionary<string, (double V, long At)> Amt = new(); public HashSet<string> Done = new();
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

    /// <summary>Ice cream: distance from the target line; going over costs triple, over 100 % spills.</summary>
    static double IceErr(double v, int target) => v > 100 ? double.PositiveInfinity : v <= target ? target - v : (v - target) * 3;

    // ═══════════════════════ player input ═══════════════════════
    public CommandResult SubmitIcecream(string connId, double amount, bool done)
    {
        var id = PlayerOf(connId);
        if (id == null) return CommandResult.Fail("請先進場");
        if (_g is not IceG g || Phase.Kind != "playing") return CommandResult.Fail("現在不能擠冰淇淋");
        if (double.IsNaN(amount) || double.IsInfinity(amount) || amount < 0) return CommandResult.Fail("數值不正確");
        if (g.Done.Contains(id)) return CommandResult.Fail("已經交出去了");
        var now = Now;
        var cap = (now - g.StartAt) / 1000.0 * IceMaxRate + 3; // can't squeeze faster than the machine
        var prev = g.Amt.TryGetValue(id, out var p) ? p.V : 0;
        var v = Math.Round(Math.Max(prev, Math.Min(Math.Min(amount, cap), 130)), 1, MidpointRounding.AwayFromZero);
        if (v > 0 && v != prev) g.Amt[id] = (v, now);
        if (done && v > 0) g.Done.Add(id);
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
                _g = new IceG { StartAt = now, EndsAt = now + 20_000, Target = 65 + Random.Shared.Next(26) };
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
        return false;
    }

    void TickFun(long now, int online)
    {
        switch (_g)
        {
            case IceG g when now >= g.EndsAt || (g.Done.Count > 0 && g.Done.Count >= online): EndGame(); break;
            case CircleG g when now >= g.EndsAt: EndGame(); break;
            case DuelG g when now >= g.EndsAt || Math.Abs(g.Pos) >= 1: EndGame(); break;
        }
    }

    List<RankRow>? EndFun()
    {
        switch (_g)
        {
            case IceG g:
            {
                var ids = IceOrder(g);
                Award(ids.Where(id => !double.IsPositiveInfinity(IceErr(g.Amt[id].V, g.Target))).ToList(), ids, g.Mine);
                return IceTop(g);
            }
            case CircleG g:
            {
                var ids = CircleOrder(g);
                Award(ids.Where(id => g.Best[id].Score > 0).ToList(), ids, g.Mine);
                return CircleTop(g);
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
        return null;
    }

    // ═══════════════════════ views ═══════════════════════
    List<string> IceOrder(IceG g) =>
        g.Amt.OrderBy(kv => IceErr(kv.Value.V, g.Target)).ThenBy(kv => kv.Value.At).Select(kv => kv.Key).ToList();

    List<RankRow> IceTop(IceG g) => Rows(IceOrder(g), id => g.Amt[id].V, id =>
    {
        var v = g.Amt[id].V;
        return v > 100 ? "溢出" : v < g.Target ? $"少 {g.Target - v:0.0}%" : v > g.Target ? $"多 {v - g.Target:0.0}%" : "剛好";
    });

    List<string> CircleOrder(CircleG g) =>
        g.Best.OrderByDescending(kv => kv.Value.Score).ThenBy(kv => kv.Value.At).Select(kv => kv.Key).ToList();

    List<RankRow> CircleTop(CircleG g) => Rows(CircleOrder(g), id => g.Best[id].Score);

    object CircleBest(CircleG g) => CircleOrder(g).Where(Players.ContainsKey).Take(3)
        .Select(id => new { player = Players[id].Tag, score = g.Best[id].Score, points = g.Best[id].Points }).ToList();

    List<RankRow> DuelMvp(DuelG g, int n) =>
        Rows(g.Counts.Where(kv => kv.Value > 0).OrderByDescending(kv => kv.Value).Select(kv => kv.Key), id => g.Counts[id], id => DuelTeams[g.Team.GetValueOrDefault(id)])
            .Take(n).ToList();

    object DuelTeamsView(DuelG g) => new[] { 0, 1 }.Select(k => new { name = DuelTeams[k], members = g.Members[k], taps = g.Taps[k] }).ToArray();

    object? GameStateFun(string view) => _g switch
    {
        IceG g => new { game = "icecream", sub = "running", endsAt = g.EndsAt, target = g.Target, top10 = IceTop(g), players = g.Amt.Count, done = g.Done.Count },
        CircleG g => new { game = "circle", sub = "running", endsAt = g.EndsAt, top10 = CircleTop(g), best = view == "host" ? CircleBest(g) : new List<object>(), attempts = g.Attempts },
        DuelG g => new { game = "duel", sub = "running", endsAt = g.EndsAt, pos = g.Pos, teams = DuelTeamsView(g), mvp = DuelMvp(g, 5) },
        _ => null,
    };

    object? LiveFun() => _g switch
    {
        IceG g => new { game = "icecream", top10 = IceTop(g), players = g.Amt.Count, done = g.Done.Count },
        CircleG g => new { game = "circle", top10 = CircleTop(g), best = CircleBest(g), attempts = g.Attempts },
        DuelG g => new { game = "duel", pos = g.Pos, taps = g.Taps.ToArray(), mvp = DuelMvp(g, 5) },
        _ => null,
    };

    object? SelfFun(string id, PlayerRecord p)
    {
        switch (_g)
        {
            case IceG g:
            {
                var has = g.Mine.TryGetValue(id, out var m);
                var v = g.Amt.TryGetValue(id, out var a) ? a.V : 0;
                var idx = IceOrder(g).IndexOf(id);
                return new { game = "icecream", amount = v, done = g.Done.Contains(id), bust = v > 100,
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
        return null;
    }
}
