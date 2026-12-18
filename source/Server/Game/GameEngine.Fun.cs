namespace YearEndRanch.Game;

// Ice-cream tower, circle drawing and the magic duel (same rules as ClientApp/src/services/gameEngine.ts).
public sealed partial class GameEngine
{
    // soft-serve (same numbers as ClientApp/src/services/softServe.ts and gameEngine.ts)
    const int IceMaxBeads = 1100, IceBeadMs = 45, IceBeadScale = 1000;
    const long IceMs = 60_000;      // a round: several ice creams of up to 45 s each
    const long IceSlackMs = 3000;   // network jitter allowed when checking how fast an ice cream grows
    const double DuelPush = 3;      // beam sensitivity: 3 × relative lead in taps per member
    public static readonly string[] DuelTeams = ["金羊學院", "藍月學院"];
    static int DuelTeamOf(int tagNo) => tagNo % 2 == 1 ? 0 : 1;

    sealed class IcePiece
    {
        public int No; public long StartAt; public List<int> Flat = new(); public int Flavor;
        /// <summary>0 being piped, 1 finished, 2 fell</summary>
        public int Status; public double Cm;
    }
    sealed class IceG
    {
        public long StartAt, EndsAt;
        /// <summary>each player's latest piece</summary>
        public Dictionary<string, IcePiece> Pieces = new();
        /// <summary>each player's best finished piece (ties go to whoever made it first)</summary>
        public Dictionary<string, (double Cm, int[] Art, long At)> Best = new();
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

    /// <summary>Height in cm (one decimal) of a swirl whose highest bead sits at maxY (× IceBeadScale); the rope is 0.2 thick.</summary>
    static double IceCm(int maxY) => Math.Round((maxY / (double)IceBeadScale + 0.2) * 100, MidpointRounding.AwayFromZero) / 10;

    /// <summary>A finished ice cream as art: [flavour, x0, y0, z0, …], every few beads (port of artOf in softServe.ts).</summary>
    static int[] IceArt(int flavor, List<int> flat, int maxBeads = 260)
    {
        var n = flat.Count / 3;
        var step = Math.Max(1, (n + maxBeads - 1) / maxBeads);
        var o = new List<int> { flavor };
        for (var i = 0; i < n; i += step) { o.Add(flat[3 * i]); o.Add(flat[3 * i + 1]); o.Add(flat[3 * i + 2]); }
        if (n > 0 && (n - 1) % step != 0) { o.Add(flat[3 * n - 3]); o.Add(flat[3 * n - 2]); o.Add(flat[3 * n - 1]); }
        return o.ToArray();
    }

    // ═══════════════════════ player input ═══════════════════════
    /// <summary>
    /// A batch of beads for piece `no`, starting at bead `from`. status 1 finishes the piece, 2 means it fell.
    /// "resync:n" asks the phone to resend from bead n.
    /// </summary>
    public CommandResult SubmitIcecream(string connId, int no, int from, int[]? beads, int flavor, int status)
    {
        var id = PlayerOf(connId);
        if (id == null) return CommandResult.Fail("請先進場");
        if (_g is not IceG g || Phase.Kind != "playing") return CommandResult.Fail("現在不能擠冰淇淋");
        if (no < 1 || from < 0 || status is < 0 or > 2 || flavor is < 0 or > 2) return CommandResult.Fail("冰淇淋格式不正確");
        if (beads == null || beads.Length % 3 != 0 || beads.Length > 1800) return CommandResult.Fail("冰淇淋格式不正確");
        for (var i = 0; i < beads.Length; i++)
            if (i % 3 == 1 ? beads[i] is < -2500 or > 8000 : Math.Abs(beads[i]) > 1300) return CommandResult.Fail("冰淇淋格式不正確");
        var now = Now;
        g.Pieces.TryGetValue(id, out var p);
        if (p == null || no > p.No)
        {
            if (p is { Status: 0 }) IceFinish(g, id, p, 1, now); // its last message never came: count it as finished
            if (from != 0) return CommandResult.Fail("resync:0");
            p = new IcePiece { No = no, StartAt = now, Flavor = flavor };
            g.Pieces[id] = p;
        }
        else if (no < p.No || p.Status != 0) return CommandResult.Fail("這一份已經結束了");
        else if (from * 3 != p.Flat.Count) return CommandResult.Fail("resync:" + p.Flat.Count / 3);
        var total = (p.Flat.Count + beads.Length) / 3;
        // the machine lays one bead every IceBeadMs; a tower can't grow faster than about 1 cm a second.
        // IceSlackMs covers a first message that took longer to arrive than the later ones (slow phone network).
        if (total > IceMaxBeads || total > (now - p.StartAt + IceSlackMs) / (double)IceBeadMs) return CommandResult.Fail("擠太快了");
        var maxY = int.MinValue;
        for (var i = 1; i < beads.Length; i += 3) maxY = Math.Max(maxY, beads[i]);
        var cm = Math.Max(p.Cm, beads.Length > 0 ? IceCm(maxY) : 0);
        if (cm > 5 + 1.4 * (now - p.StartAt + IceSlackMs) / 1000.0) return CommandResult.Fail("擠太快了");
        p.Flat.AddRange(beads); p.Cm = cm;
        if (status != 0) IceFinish(g, id, p, status, now);
        _dSelf.Add(id); _dLive = true;
        return CommandResult.Success;
    }

    /// <summary>A piece ends: a finished one may become the player's best; one that fell never counts.</summary>
    static void IceFinish(IceG g, string id, IcePiece p, int status, long now)
    {
        p.Status = status;
        if (status == 1 && p.Cm > 0 && p.Cm > (g.Best.TryGetValue(id, out var b) ? b.Cm : 0)) g.Best[id] = (p.Cm, IceArt(p.Flavor, p.Flat), now);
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
                // pieces still being piped when time runs out count as finished
                foreach (var (pid, p) in g.Pieces) if (p.Status == 0) IceFinish(g, pid, p, 1, Now);
                Award(IceOrder(g), g.Pieces.Keys.ToList(), g.Mine);
                return IceTop(g, live: false);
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
    /// <summary>Best finished ice cream first; same height → whoever made it first.</summary>
    static List<string> IceOrder(IceG g) => g.Best.OrderByDescending(kv => kv.Value.Cm).ThenBy(kv => kv.Value.At).Select(kv => kv.Key).ToList();

    /// <summary>
    /// Top 10 by best finished height, or, while playing, by a taller piece still being piped.
    /// Art rides along for the first `withArt` rows only, to keep live updates small.
    /// </summary>
    List<RankRow> IceTop(IceG g, bool live, int withArt = 10)
    {
        var rows = new List<(string Id, double Cm, long At, bool Pouring, Func<int[]> Art)>();
        foreach (var (id, b) in g.Best) rows.Add((id, b.Cm, b.At, false, () => b.Art));
        if (live)
            foreach (var (id, p) in g.Pieces)
            {
                if (p.Status != 0 || p.Cm <= (g.Best.TryGetValue(id, out var b) ? b.Cm : 0)) continue;
                var i = rows.FindIndex(r => r.Id == id); if (i >= 0) rows.RemoveAt(i);
                rows.Add((id, p.Cm, p.StartAt, true, () => IceArt(p.Flavor, p.Flat)));
            }
        var list = new List<RankRow>();
        foreach (var r in rows.OrderByDescending(r => r.Cm).ThenBy(r => r.At).Take(10))
        {
            if (!Players.TryGetValue(r.Id, out var pr)) continue;
            var k = list.Count;
            list.Add(new RankRow(k + 1, pr.Tag, r.Cm, r.Pouring ? "擠製中" : null, k < withArt ? r.Art() : null));
        }
        return list;
    }

    static double IceHighest(IceG g) =>
        Math.Max(g.Best.Count == 0 ? 0 : g.Best.Values.Max(b => b.Cm), g.Pieces.Values.Where(p => p.Status == 0).Select(p => p.Cm).DefaultIfEmpty(0).Max());
    static int IcePouring(IceG g) => g.Pieces.Values.Count(p => p.Status == 0);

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
        IceG g => new { game = "icecream", sub = "running", endsAt = g.EndsAt, top10 = IceTop(g, true, view == "host" ? 3 : 0), players = g.Pieces.Count, pouring = IcePouring(g), highest = IceHighest(g) },
        CircleG g => new { game = "circle", sub = "running", endsAt = g.EndsAt, top10 = CircleTop(g), best = view == "host" ? CircleBest(g) : new List<object>(), attempts = g.Attempts },
        DuelG g => new { game = "duel", sub = "running", endsAt = g.EndsAt, pos = g.Pos, teams = DuelTeamsView(g), mvp = DuelMvp(g, 5) },
        _ => GameStateParty(view),
    };

    object? LiveFun() => _g switch
    {
        IceG g => new { game = "icecream", top10 = IceTop(g, true, 3), players = g.Pieces.Count, pouring = IcePouring(g), highest = IceHighest(g) },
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
                var hasBest = g.Best.TryGetValue(id, out var b);
                return new { game = "icecream", piece = g.Pieces.TryGetValue(id, out var pc) ? pc.No : 0,
                    best = hasBest ? b.Cm : (double?)null, bestArt = hasBest && Phase.Kind == "roundResult" ? b.Art : null,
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
