using System.Text.Json;

namespace YearEndRanch.Game;

// 羊群心理學（多數決）與閃電羊反應力（same rules as ClientApp/src/services/gameEngine.ts).
public sealed partial class GameEngine
{
    const int HerdPts = 20;            // per question, for picking the majority
    const long HerdMs = 10_000;
    const int HerdPerRoundMax = 20;
    const int FlashRounds = 3, FlashTrialRounds = 2;
    const long FlashGoMs = 2500, FlashBetweenMs = 3000;
    const int FlashMinMs = 100, FlashMaxMs = 2500, FlashMissMs = 1000;

    public List<HerdQuestion> Herd = DefaultHerd.Create();
    HashSet<string> _herdPlayed = new(); // question ids asked in real rounds

    sealed class HerdG
    {
        public List<HerdQuestion> Questions = new();
        public string Sub = "question"; public int Index = -1; public long QStart; public long? EndsAt;
        public Dictionary<string, (int C, long Ms)> Answers = new();
        public Dictionary<string, int> Totals = new(); public Dictionary<string, long> TotalMs = new();
        public Dictionary<string, int> LastPts = new(); public int[] Dist = []; public int[] Majority = [];
        public Dictionary<string, (int Rank, int Pts)> Mine = new();
    }

    sealed class FlashG
    {
        public string Sub = "wait"; public int Round = 1, Total = FlashRounds; public long GoAt, GoStart; public long? EndsAt;
        /// <summary>per player, per round: 0 = no tap, -1 = false start, otherwise reaction ms</summary>
        public Dictionary<string, int[]> Times = new();
        public List<RankRow> RoundTop = new();
        public Dictionary<string, (int Rank, int Pts)> Mine = new();
    }

    static long FlashWait() => 2000 + Random.Shared.Next(3001); // red for 2–5 s, never announced

    // ═══════════════════════ player input ═══════════════════════
    public CommandResult AnswerHerd(string connId, int index, int c)
    {
        var id = PlayerOf(connId);
        if (id == null) return CommandResult.Fail("請先進場");
        if (_g is not HerdG g || g.Sub != "question" || g.Index != index) return CommandResult.Fail("這題已經結束了");
        if (c < 0 || c >= g.Dist.Length) return CommandResult.Fail("選項不正確");
        if (!g.Answers.TryAdd(id, (c, Now - g.QStart))) return CommandResult.Fail("已經選過了");
        g.Dist[c]++;
        _dSelf.Add(id); _dLive = true;
        return CommandResult.Success;
    }

    /// <summary>The phone measures the reaction itself (green shown → finger down), so network lag doesn't count.</summary>
    public CommandResult SubmitFlash(string connId, int round, int ms)
    {
        var id = PlayerOf(connId);
        if (id == null) return CommandResult.Fail("請先進場");
        if (_g is not FlashG g || Phase.Kind != "playing" || round != g.Round || g.Sub == "between") return CommandResult.Fail("這一輪已經結束了");
        if (!g.Times.TryGetValue(id, out var t)) g.Times[id] = t = new int[g.Total];
        if (t[round - 1] != 0) return CommandResult.Fail("這一輪已經按過了");
        // a tap while the server still shows red, or one faster than humanly possible, is a false start
        t[round - 1] = g.Sub == "wait" || ms < FlashMinMs ? -1 : Math.Min(ms, FlashMaxMs);
        _dSelf.Add(id); _dLive = true;
        return CommandResult.Success;
    }

    // ═══════════════════════ lifecycle ═══════════════════════
    bool StartParty(string game, long now, bool trial)
    {
        switch (game)
        {
            case "herd":
                _g = new HerdG { Questions = trial ? DefaultHerd.Demo() : HerdPick() };
                HerdNext();
                return true;
            case "flash":
                _g = new FlashG { GoAt = now + FlashWait(), Total = trial ? FlashTrialRounds : FlashRounds };
                return true;
        }
        return false;
    }

    void TickParty(long now, int online)
    {
        switch (_g)
        {
            case HerdG h:
                if (h.Sub == "question" && (now >= h.EndsAt || (h.Answers.Count > 0 && h.Answers.Count >= online))) HerdReveal();
                break;
            case FlashG f:
                if (f.Sub == "wait" && now >= f.GoAt)
                {
                    f.Sub = "go"; f.GoStart = now; f.EndsAt = now + FlashGoMs;
                    _dSnap = _dSelfAll = _dLive = true;
                }
                else if (f.Sub == "go")
                {
                    var tapped = f.Times.Values.Count(t => t[f.Round - 1] != 0);
                    if (now >= f.EndsAt || (tapped > 0 && tapped >= online)) FlashBetween(f, now);
                }
                else if (f.Sub == "between" && now >= f.EndsAt)
                {
                    if (f.Round >= f.Total) { EndGame(); return; }
                    f.Round++; f.Sub = "wait"; f.GoAt = now + FlashWait(); f.EndsAt = null; f.RoundTop = new();
                    _dSnap = _dSelfAll = _dLive = true;
                }
                break;
        }
    }

    List<RankRow>? EndParty()
    {
        switch (_g)
        {
            case HerdG h:
                if (h.Sub == "question") HerdReveal();
                return HerdTop(h);
            case FlashG f:
            {
                if (f.Sub == "go") FlashBetween(f, Now);
                var ids = FlashOrder(f);
                Award(ids, ids, f.Mine);
                return FlashTop(f);
            }
        }
        return null;
    }

    CommandResult? CommandParty(string type, JsonElement cmd)
    {
        switch (type)
        {
            case "herdUpsert":
            {
                if (_g is HerdG && Phase.Kind == "playing") return CommandResult.Fail("羊群心理學進行中，結束後再編輯");
                if (!cmd.TryGetProperty("question", out var q)) return CommandResult.Fail("缺少題目");
                var text = (Str(q, "text") ?? "").Trim();
                var opts = q.TryGetProperty("options", out var oa) && oa.ValueKind == JsonValueKind.Array
                    ? oa.EnumerateArray().Select(x => (x.GetString() ?? "").Trim()).Where(o => o.Length > 0).ToArray() : [];
                if (text.Length == 0) return CommandResult.Fail("請填題目");
                if (opts.Length is < 2 or > 4) return CommandResult.Fail("選項要 2～4 個");
                var id = Str(q, "id");
                if (string.IsNullOrWhiteSpace(id)) id = Rid(8);
                var clean = new HerdQuestion { Id = id, Text = text[..Math.Min(text.Length, 120)], Options = opts.Select(o => o[..Math.Min(o.Length, 40)]).ToArray() };
                var i = Herd.FindIndex(x => x.Id == id);
                if (i >= 0) Herd[i] = clean; else Herd.Add(clean);
                _dAdmin = SaveDirty = true; return CommandResult.Success;
            }
            case "herdDelete":
                if (_g is HerdG && Phase.Kind == "playing") return CommandResult.Fail("羊群心理學進行中，結束後再編輯");
                if (Herd.Count <= 1) return CommandResult.Fail("至少要保留一題");
                Herd.RemoveAll(q => q.Id == Str(cmd, "id")); _dAdmin = SaveDirty = true; return CommandResult.Success;
            case "herdReorder":
            {
                if (_g is HerdG && Phase.Kind == "playing") return CommandResult.Fail("羊群心理學進行中，結束後再編輯");
                var ids = cmd.TryGetProperty("ids", out var arr) && arr.ValueKind == JsonValueKind.Array ? arr.EnumerateArray().Select(x => x.GetString() ?? "").ToList() : [];
                var map = Herd.ToDictionary(q => q.Id);
                var next = ids.Distinct().Where(map.ContainsKey).Select(id => map[id]).ToList();
                if (next.Count != Herd.Count) return CommandResult.Fail("題目清單不一致，請重新整理");
                Herd = next; _dAdmin = SaveDirty = true; return CommandResult.Success;
            }
            case "herdRestoreDefaults":
                if (_g is HerdG && Phase.Kind == "playing") return CommandResult.Fail("羊群心理學進行中，結束後再編輯");
                Herd = DefaultHerd.Create(); _herdPlayed.Clear(); _dAdmin = SaveDirty = true; return CommandResult.Success;
            case "herdPerRound":
                if (!cmd.TryGetProperty("value", out var pv) || !pv.TryGetInt32(out var per) || per is < 1 or > HerdPerRoundMax) return CommandResult.Fail($"每局題數要 1～{HerdPerRoundMax}");
                _options.HerdPerRound = per; _dSnap = SaveDirty = true; return CommandResult.Success;
            case "herdClearPlayed":
                _herdPlayed.Clear(); _dAdmin = SaveDirty = true; return CommandResult.Success;
        }
        return null;
    }

    // ── herd
    /// <summary>The next round's questions: bank order, unasked first; when those run out, start again from the top.</summary>
    List<HerdQuestion> HerdPick() => Herd.Where(q => !_herdPlayed.Contains(q.Id)).Concat(Herd.Where(q => _herdPlayed.Contains(q.Id))).Take(_options.HerdPerRound).ToList();

    void HerdNext()
    {
        var h = (HerdG)_g!;
        h.Index++;
        if (!Trial && h.Index < h.Questions.Count)
        {
            if (Herd.All(q => _herdPlayed.Contains(q.Id))) _herdPlayed.Clear(); // whole bank asked: new cycle
            _herdPlayed.Add(h.Questions[h.Index].Id); _dAdmin = SaveDirty = true;
        }
        h.Sub = "question"; h.Answers.Clear(); h.LastPts.Clear(); h.Majority = [];
        h.Dist = new int[h.Index < h.Questions.Count ? h.Questions[h.Index].Options.Length : 0];
        h.QStart = Now; h.EndsAt = h.QStart + HerdMs;
        _dSnap = _dSelfAll = _dLive = true;
    }

    void HerdReveal()
    {
        var h = (HerdG)_g!;
        var max = h.Dist.Length == 0 ? 0 : h.Dist.Max();
        h.Majority = max == 0 ? [] : Enumerable.Range(0, h.Dist.Length).Where(i => h.Dist[i] == max).ToArray();
        foreach (var (id, a) in h.Answers)
        {
            var pts = h.Majority.Contains(a.C) ? HerdPts : 0;
            h.LastPts[id] = pts;
            h.Totals[id] = h.Totals.GetValueOrDefault(id) + pts;
            h.TotalMs[id] = h.TotalMs.GetValueOrDefault(id) + a.Ms;
            AddPoints(id, pts);
        }
        h.Sub = "reveal"; h.EndsAt = null;
        _dSnap = _dSelfAll = true;
    }

    /// <summary>Most majority picks first; ties → the quicker voter.</summary>
    List<RankRow> HerdTop(HerdG h) => Rows(
        h.Totals.Where(kv => kv.Value > 0).OrderByDescending(kv => kv.Value).ThenBy(kv => h.TotalMs.GetValueOrDefault(kv.Key)).Select(kv => kv.Key),
        id => h.Totals[id], id => $"跟對 {h.Totals[id] / HerdPts} 題");

    // ── flash
    void FlashBetween(FlashG f, long now)
    {
        var r = f.Round - 1;
        f.RoundTop = Rows(f.Times.Where(kv => kv.Value[r] > 0).OrderBy(kv => kv.Value[r]).Select(kv => kv.Key), id => f.Times[id][r]).Take(5).ToList();
        f.Sub = "between"; f.EndsAt = now + FlashBetweenMs;
        _dSnap = _dSelfAll = _dLive = true;
    }

    /// <summary>Count a tap immediately, but only charge a missed round once it closes.</summary>
    static int FlashScore(FlashG f, int[] t)
    {
        var rounds = f.Sub == "between" || t[f.Round - 1] != 0 ? f.Round : f.Round - 1;
        return t.Take(rounds).Min(v => v > 0 ? v : FlashMissMs);
    }

    static int FlashBest(int[] t) => t.Where(v => v > 0).DefaultIfEmpty(0).Min();

    List<string> FlashOrder(FlashG f) =>
        f.Times.Where(kv => kv.Value.Any(v => v != 0))
            .OrderBy(kv => FlashScore(f, kv.Value)).ThenBy(kv => FlashBest(kv.Value) is var b && b > 0 ? b : int.MaxValue)
            .Select(kv => kv.Key).ToList();

    List<RankRow> FlashTop(FlashG f) => Rows(FlashOrder(f), id => FlashScore(f, f.Times[id]),
        id => FlashBest(f.Times[id]) is var b && b > 0 ? $"最快 {b} ms" : "全部犯規");

    // ═══════════════════════ views ═══════════════════════
    object? GameStateParty(string view)
    {
        switch (_g)
        {
            case HerdG h:
            {
                var q = h.Index >= 0 && h.Index < h.Questions.Count ? h.Questions[h.Index] : null;
                return new
                {
                    game = "herd", sub = h.Sub, index = h.Index, total = h.Questions.Count, endsAt = h.EndsAt, timeLimit = HerdMs,
                    question = q == null ? null : new { text = q.Text, options = q.Options },
                    answered = h.Answers.Count,
                    reveal = h.Sub == "reveal" ? new { distribution = h.Dist.ToArray(), majority = h.Majority, top10 = HerdTop(h) } : null,
                };
            }
            case FlashG f:
            {
                var r = f.Round - 1;
                return new
                {
                    game = "flash", sub = f.Sub, round = f.Round, total = f.Total, endsAt = f.EndsAt, // GoAt is never sent
                    reacted = f.Times.Values.Count(t => t[r] > 0), fouls = f.Times.Values.Count(t => t[r] < 0),
                    roundTop = f.Sub == "between" ? f.RoundTop : null, top10 = FlashTop(f),
                };
            }
        }
        return null;
    }

    object? LiveParty() => _g switch
    {
        HerdG h => new { game = "herd", answered = h.Answers.Count, online = OnlineIds().Count },
        FlashG f => new { game = "flash", reacted = f.Times.Values.Count(t => t[f.Round - 1] > 0), fouls = f.Times.Values.Count(t => t[f.Round - 1] < 0) },
        _ => null,
    };

    object? SelfParty(string id)
    {
        switch (_g)
        {
            case HerdG h:
            {
                var has = h.Answers.TryGetValue(id, out var a);
                return new
                {
                    game = "herd", index = h.Index, choice = has ? a.C : (int?)null,
                    inHerd = h.Sub == "reveal" && has ? h.Majority.Contains(a.C) : (bool?)null,
                    points = h.Sub == "reveal" ? h.LastPts.GetValueOrDefault(id) : (int?)null,
                    herdTotal = h.Totals.GetValueOrDefault(id),
                };
            }
            case FlashG f:
            {
                var has = f.Mine.TryGetValue(id, out var m);
                var t = f.Times.TryGetValue(id, out var tt) ? tt : new int[f.Total];
                var played = t.Any(v => v != 0);
                var idx = has ? -1 : played ? FlashOrder(f).IndexOf(id) : -1;
                return new
                {
                    game = "flash", round = f.Round, times = t,
                    // Keep the existing wire field for the fastest single time.
                    avg = played ? FlashScore(f, t) : (int?)null,
                    rank = has && m.Rank > 0 ? m.Rank : idx >= 0 ? idx + 1 : (int?)null,
                    points = has ? m.Pts : (int?)null,
                };
            }
        }
        return null;
    }
}
