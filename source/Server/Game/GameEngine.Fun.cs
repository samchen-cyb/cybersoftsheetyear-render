namespace YearEndRanch.Game;

// Circle drawing (same rules as ClientApp/src/services/gameEngine.ts).
public sealed partial class GameEngine
{
    sealed class CircleG
    {
        public long StartAt, EndsAt; public int Attempts;
        public Dictionary<string, (double Score, int[] Points, long At)> Best = new();
        public Dictionary<string, double> Last = new(); public Dictionary<string, int> Tries = new();
        public Dictionary<string, (int Rank, int Pts)> Mine = new();
    }

    // ═══════════════════════ player input ═══════════════════════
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

    // ═══════════════════════ lifecycle hooks ═══════════════════════
    bool StartFun(string game, long now, bool trial)
    {
        switch (game)
        {
            case "circle":
                _g = new CircleG { StartAt = now, EndsAt = now + 30_000 };
                return true;
        }
        return StartParty(game, now, trial);
    }

    void TickFun(long now, int online)
    {
        switch (_g)
        {
            case CircleG g when now >= g.EndsAt: EndGame(); break;
            default: TickParty(now, online); break;
        }
    }

    List<RankRow>? EndFun()
    {
        switch (_g)
        {
            case CircleG g:
            {
                var ids = CircleOrder(g);
                Award(ids.Where(id => g.Best[id].Score > 0).ToList(), ids, g.Mine);
                return CircleTop(g, art: true);
            }
        }
        return EndParty();
    }

    // ═══════════════════════ views ═══════════════════════
    List<string> CircleOrder(CircleG g) =>
        g.Best.OrderByDescending(kv => kv.Value.Score).ThenBy(kv => kv.Value.At).Select(kv => kv.Key).ToList();

    List<RankRow> CircleTop(CircleG g, bool art = false) => Rows(CircleOrder(g), id => g.Best[id].Score, null, art ? id => g.Best[id].Points : null);

    object CircleBest(CircleG g) => CircleOrder(g).Where(Players.ContainsKey).Take(3)
        .Select(id => new { player = Players[id].Tag, score = g.Best[id].Score, points = g.Best[id].Points }).ToList();

    object? GameStateFun(string view) => _g switch
    {
        CircleG g => new { game = "circle", sub = "running", endsAt = g.EndsAt, top10 = CircleTop(g), best = view == "host" ? CircleBest(g) : new List<object>(), attempts = g.Attempts },
        _ => GameStateParty(view),
    };

    object? LiveFun() => _g switch
    {
        CircleG g => new { game = "circle", top10 = CircleTop(g), best = CircleBest(g), attempts = g.Attempts },
        _ => LiveParty(),
    };

    object? SelfFun(string id)
    {
        switch (_g)
        {
            case CircleG g:
            {
                var has = g.Mine.TryGetValue(id, out var m);
                var idx = CircleOrder(g).IndexOf(id);
                return new { game = "circle", best = g.Best.TryGetValue(id, out var b) ? b.Score : (double?)null,
                    last = g.Last.TryGetValue(id, out var l) ? l : (double?)null, tries = g.Tries.GetValueOrDefault(id),
                    rank = has && m.Rank > 0 ? m.Rank : idx >= 0 ? idx + 1 : (int?)null, points = has ? m.Pts : (int?)null };
            }
        }
        return SelfParty(id);
    }
}
