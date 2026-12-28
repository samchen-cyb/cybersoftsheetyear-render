using System.Text.Json;

namespace YearEndRanch.Game;

public sealed partial class GameEngine
{
    // ── per-game state ──
    sealed class CountG
    {
        public string Sub = "flock"; public long? EndsAt; public int Actual; public object? Tally; public List<object> Jumps = new(); public long StartAt;
        public Dictionary<string, (int V, long At)> Guesses = new(); public List<RankRow> Top10 = new();
        public Dictionary<string, (int Rank, int Pts)> Mine = new();
    }
    abstract class TapG
    {
        public abstract string Game { get; }
        public long StartAt, EndsAt; public double Rate;
        public Dictionary<string, int> Counts = new(); public Dictionary<string, long> Seqs = new();
        /// <summary>every tap the phone reported; Counts is what the speed cap has let through so far</summary>
        public Dictionary<string, int> Raw = new();
        public Dictionary<string, (int Rank, int Pts)> Mine = new();
    }
    sealed class RaceG : TapG { public override string Game => "race"; public string Mode = "tap"; public int Goal; public List<string> Order = new(); }
    sealed class ShearG : TapG { public override string Game => "shear"; public int Total; public int WoolPerSheep; }

    static string? GameOf(object? g) => g switch
    {
        CountG => "count", RaceG => "race", ShearG => "shear",
        IceG => "icecream", CircleG => "circle", HerdG => "herd", FlashG => "flash", _ => null
    };

    // ═══════════════════════ commands ═══════════════════════
    public CommandResult Command(JsonElement cmd)
    {
        string type = Str(cmd, "type") ?? "";
        var busy = Phase.Kind is "playing" or "countdown";
        var cur = Phase.Game;
        switch (type)
        {
            case "selectStage":
            {
                var st = _stages.FirstOrDefault(x => x.Id == Str(cmd, "id"));
                if (st == null) return CommandResult.Fail("找不到這個關卡，請重新整理");
                if (busy) return CommandResult.Fail("目前關卡還在進行，請先結束或跳過");
                if (cmd.TryGetProperty("options", out var o) && o.ValueKind == JsonValueKind.Object)
                {
                    var rm = Str(o, "raceMode"); if (rm is "tap" or "shake") _options.RaceMode = rm;
                }
                return EnterStage(st);
            }
            case "stageAdd":
            {
                var game = Str(cmd, "game");
                if (!Games.IsValid(game)) return CommandResult.Fail("未知的遊戲");
                if (_stages.Count >= 30) return CommandResult.Fail("最多 30 關");
                var st = new Stage { Id = game + "-" + Rid(5), Game = game!, Title = CleanTitle(Str(cmd, "title")) };
                var at = _stages.FindIndex(x => x.Id == Str(cmd, "after"));
                _stages.Insert(at < 0 ? _stages.Count : at + 1, st);
                return StagesChanged();
            }
            case "stageUpdate":
            {
                var st = _stages.FirstOrDefault(x => x.Id == Str(cmd, "id"));
                if (st == null) return CommandResult.Fail("找不到這個關卡，請重新整理");
                st.Title = CleanTitle(Str(cmd, "title"));
                return StagesChanged();
            }
            case "stageDelete":
            {
                var id = Str(cmd, "id");
                var i = _stages.FindIndex(x => x.Id == id);
                if (i < 0) return CommandResult.Fail("找不到這個關卡，請重新整理");
                if (StageLocked(id)) return CommandResult.Fail("這一關正在進行，不能刪除");
                if (_stages.Count <= 1) return CommandResult.Fail("至少要保留一關");
                _stages.RemoveAt(i); _completed.Remove(id!);
                if (_current == id) _current = null;
                return StagesChanged();
            }
            case "stageReorder":
            {
                var ids = cmd.TryGetProperty("ids", out var arr) && arr.ValueKind == JsonValueKind.Array ? arr.EnumerateArray().Select(x => x.GetString() ?? "").ToList() : [];
                var map = _stages.ToDictionary(x => x.Id);
                var next = ids.Distinct().Where(map.ContainsKey).Select(id => map[id]).ToList();
                if (next.Count != _stages.Count) return CommandResult.Fail("關卡清單不一致，請重新整理");
                if (_current != null && StageLocked(_current) && next.FindIndex(x => x.Id == _current) != _stages.FindIndex(x => x.Id == _current))
                    return CommandResult.Fail("進行中的關卡不能移動");
                _stages = next;
                return StagesChanged();
            }
            case "showRules":
                if (cur == null) return CommandResult.Fail("請先選擇關卡");
                if (busy) return CommandResult.Fail("關卡進行中");
                return SetPhase(Phase.Rules(cur));
            case "startTrial":
                if (Phase.Kind != "rules") return CommandResult.Fail("請先顯示規則");
                return SetPhase(new Phase { Kind = "countdown", Game = Phase.Game, EndsAt = Now + CountdownMs, Trial = true });
            case "startCountdown":
                if (Phase.Kind != "rules") return CommandResult.Fail("請先顯示規則");
                return SetPhase(new Phase { Kind = "countdown", Game = Phase.Game, EndsAt = Now + CountdownMs });
            case "advance": return Advance();
            case "showRoundResult":
                if (Phase.Kind == "playing") { EndGame(); return CommandResult.Success; }
                return CommandResult.Fail("目前沒有進行中的關卡");
            case "showLeaderboard":
                if (busy) return CommandResult.Fail("關卡進行中");
                ShowLeaderboard(); return CommandResult.Success;
            case "backToLobby":
                if (busy) return CommandResult.Fail("關卡進行中");
                _g = null; _current = null; return SetPhase(Phase.Lobby());
            case "skipGame":
                if (Str(cmd, "confirmToken") != "confirmed") return CommandResult.Fail("需要二次確認");
                if (cur == null) return CommandResult.Fail("目前沒有關卡可以跳過");
                RevertRound(); if (_current != null) _completed.Add(_current); _g = null; ShowLeaderboard();
                return CommandResult.Success;
            case "forceReset":
                if (Str(cmd, "confirmToken") != "confirmed") return CommandResult.Fail("需要二次確認");
                if (Str(cmd, "scope") == "round")
                {
                    if (cur == null) return CommandResult.Fail("目前沒有關卡");
                    RevertRound(); _g = null; return SetPhase(Phase.Rules(cur));
                }
                foreach (var r in Players.Values) r.TotalScore = 0;
                _completed.Clear(); _herdPlayed.Clear(); _prevRanks.Clear(); _roundPoints.Clear(); _g = null; _current = null;
                _dSelfAll = SaveDirty = true;
                return SetPhase(Phase.Lobby());
            case "playerRemove":
            {
                var id = Str(cmd, "id");
                if (id == null || !Players.Remove(id, out var r)) return CommandResult.Fail("找不到玩家");
                _byToken.Remove(r.Token); _byEmp.Remove(r.Tag.EmpNo);
                foreach (var c in _conns.Values) if (c.PlayerId == id) c.PlayerId = null;
                _kicks.Add(new OutMsg("p:" + id, "Kicked", new { reason = "unbound" }));
                _dSnap = _dAdmin = SaveDirty = true; return CommandResult.Success;
            }
        }
        return CommandParty(type, cmd) ?? CommandResult.Fail("未知的指令：" + type);
    }

    static string? Str(JsonElement e, string name) =>
        e.ValueKind == JsonValueKind.Object && e.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;

    CommandResult Advance()
    {
        var next = _stages.FirstOrDefault(x => !_completed.Contains(x.Id));
        switch (Phase.Kind)
        {
            case "lobby":
                if (next == null) return CommandResult.Fail("全部關卡都玩過了");
                return EnterStage(next);
            case "rules":
                return SetPhase(new Phase { Kind = "countdown", Game = Phase.Game, EndsAt = Now + CountdownMs });
            case "countdown": return CommandResult.Fail("倒數中");
            case "playing":
                switch (_g)
                {
                    case CountG c:
                        if (c.Sub == "flock") CountToAnswer(); else if (c.Sub == "answer") CountReveal(); else EndGame();
                        return CommandResult.Success;
                    case HerdG h:
                        if (h.Sub == "question") HerdReveal(); else if (h.Index + 1 < h.Questions.Count) HerdNext(); else EndGame();
                        return CommandResult.Success;
                    case null: return CommandResult.Fail("狀態錯誤");
                    default: EndGame(); return CommandResult.Success;
                }
            case "roundResult":
                // after a practice run, back to the same rules card for the real thing
                if (Trial) { _g = null; return SetPhase(Phase.Rules(Phase.Game!)); }
                ShowLeaderboard(); return CommandResult.Success;
            case "leaderboard":
                if (next == null) { _current = null; return SetPhase(Phase.Lobby()); }
                return EnterStage(next);
        }
        return CommandResult.Fail("狀態錯誤");
    }

    // ═══════════════════════ stages ═══════════════════════
    CommandResult EnterStage(Stage st)
    {
        _g = null; _roundPoints.Clear(); _current = st.Id;
        return SetPhase(Phase.Rules(st.Game));
    }

    /// <summary>The current stage can't be deleted or moved while its rules, game or results are on screen.</summary>
    bool StageLocked(string? id) => id != null && id == _current && Phase.Kind is "rules" or "countdown" or "playing" or "roundResult";

    static string? CleanTitle(string? t)
    {
        t = t?.Trim();
        return string.IsNullOrEmpty(t) ? null : t[..Math.Min(t.Length, 20)];
    }

    CommandResult StagesChanged()
    {
        _dSnap = _dAdmin = SaveDirty = true;
        return CommandResult.Success;
    }

    // ═══════════════════════ lifecycle ═══════════════════════
    CommandResult SetPhase(Phase p)
    {
        Phase = p;
        _dSnap = _dSelfAll = _dAdmin = SaveDirty = true;
        return CommandResult.Success;
    }

    /// <summary>true while a practice run (or its results) is on screen</summary>
    bool Trial => Phase.Trial == true;

    void StartGame(string game)
    {
        var trial = Trial;
        var now = Now;
        _roundPoints.Clear();
        var online = OnlineIds();
        var rnd = Random.Shared;
        switch (game)
        {
            case "count":
            {
                _g = MakeFlock(trial, now);
                break;
            }
            case "race":
            {
                var shake = _options.RaceMode == "shake";
                _g = new RaceG { Mode = _options.RaceMode, Goal = shake ? 80 : 120, Rate = shake ? 6 : RaceTapRate, StartAt = now, EndsAt = now + 45_000 };
                break;
            }
            case "shear":
                _g = new ShearG { StartAt = now, EndsAt = now + 20_000, Rate = 15, WoolPerSheep = Math.Max(60, online.Count * 16) };
                break;
            default:
                if (!StartFun(game, now, trial)) return;
                break;
        }
        SetPhase(new Phase { Kind = "playing", Game = game, Trial = trial ? true : null });
        _dLive = true;
    }

    List<RankRow> Rows(IEnumerable<string> ids, Func<string, double> val, Func<string, string?>? detail = null, Func<string, int[]>? art = null)
    {
        var list = new List<RankRow>();
        foreach (var id in ids)
        {
            if (list.Count >= 10) break;
            if (Players.TryGetValue(id, out var r)) list.Add(new RankRow(list.Count + 1, r.Tag, val(id), detail?.Invoke(id), art?.Invoke(id)));
        }
        return list;
    }

    void EndGame()
    {
        var g = _g;
        if (g == null) return;
        var top10 = new List<RankRow>();
        switch (g)
        {
            case CountG c:
                if (c.Sub != "reveal") CountReveal();
                top10 = c.Top10;
                break;
            case RaceG r:
            {
                var ids = RaceOrder(r);
                var ranked = ids.Where(id => r.Counts.GetValueOrDefault(id) > 0).ToList();
                Award(ranked, ranked, r.Mine);
                top10 = Rows(ranked, id => r.Counts.GetValueOrDefault(id), id => r.Order.Contains(id) ? "抵達終點" : null);
                break;
            }
            case ShearG s:
            {
                var ids = s.Counts.Where(kv => kv.Value > 0).OrderByDescending(kv => kv.Value).Select(kv => kv.Key).ToList();
                Award(ids, ids, s.Mine);
                top10 = Rows(ids, id => s.Counts.GetValueOrDefault(id));
                break;
            }
            default:
                top10 = EndFun() ?? top10;
                break;
        }
        // a practice run never completes the stage
        if (_current != null && !Trial) _completed.Add(_current);
        SetPhase(new Phase { Kind = "roundResult", Game = GameOf(g), Top10 = top10, Trial = Trial ? true : null });
    }

    void Award(List<string> ordered, IEnumerable<string> participants, Dictionary<string, (int Rank, int Pts)> mine)
    {
        mine.Clear();
        for (var i = 0; i < Math.Min(10, ordered.Count); i++) { mine[ordered[i]] = (i + 1, RankPoints(i + 1)); AddPoints(ordered[i], RankPoints(i + 1)); }
        foreach (var id in participants) if (!mine.ContainsKey(id)) { mine[id] = (0, 10); AddPoints(id, 10); }
    }

    void AddPoints(string id, int pts)
    {
        if (pts == 0 || Trial || !Players.TryGetValue(id, out var r)) return; // practice runs score nothing
        r.TotalScore += pts;
        _roundPoints[id] = _roundPoints.GetValueOrDefault(id) + pts;
        _dSelf.Add(id); _dAdmin = SaveDirty = true;
    }

    void RevertRound()
    {
        foreach (var (id, pts) in _roundPoints) if (Players.TryGetValue(id, out var r)) r.TotalScore -= pts;
        _roundPoints.Clear();
        _dSelfAll = SaveDirty = true;
    }

    void ShowLeaderboard()
    {
        var ranks = Ranks();
        var movers = new Dictionary<string, int>();
        foreach (var (id, rank) in ranks) if (_prevRanks.TryGetValue(id, out var prev) && prev != rank) movers[id] = prev - rank;
        var top = Players.Values.OrderBy(r => ranks[r.Tag.Id]).ThenBy(r => r.JoinedAt).Take(10)
            .Select(r => new RankRow(ranks[r.Tag.Id], r.Tag, r.TotalScore)).ToList();
        _prevRanks = ranks;
        SetPhase(new Phase { Kind = "leaderboard", Top10 = top, Movers = movers });
    }

    // ── count
    /// <summary>One 數羊 round: sheep running right (+1), left (-1) and golden ones (+2) over about 18 s. The running total never drops below 0.</summary>
    static CountG MakeFlock(bool trial, long now)
    {
        var rnd = Random.Shared;
        var n = trial ? 10 + rnd.Next(3) : 28 + rnd.Next(7); // practice: a short flock
        var left = trial ? 2 + rnd.Next(2) : 6 + rnd.Next(4);
        var gold = trial ? 1 + rnd.Next(2) : 3 + rnd.Next(3);
        var vals = Enumerable.Range(0, n).Select(i => i < left ? -1 : i < left + gold ? 2 : 1).ToArray();
        rnd.Shuffle(vals);
        for (int i = 0, sum = 0; i < n; sum += vals[i++])
            if (vals[i] < 0 && sum == 0) { var k = Array.FindIndex(vals, i, v => v > 0); (vals[i], vals[k]) = (vals[k], vals[i]); }
        var jumps = new List<(long T, int Speed, int Lane, int V)>();
        // a jump time is when the sheep is over the fence; it enters at its edge 0.55 × its crossing time
        // earlier, so the first jump waits long enough for even the slowest sheep to walk in from the edge
        double t = FlockLeadMs;
        while (jumps.Count < n)
        {
            var burst = 1 + rnd.Next(4);
            var speed = 1 + rnd.Next(3);
            for (var i = 0; i < burst && jumps.Count < n; i++)
            {
                jumps.Add(((long)t, speed, rnd.Next(3), vals[jumps.Count]));
                t += 170 + rnd.NextDouble() * 230;
            }
            t += 150 + rnd.NextDouble() * 450;
        }
        // 0.6 × the crossing time after its jump a sheep has left the screen
        var end = (long)jumps.Max(j => j.T + 0.6 * CrossMs[j.Speed]);
        return new CountG { Sub = "flock", EndsAt = now + end + 400, StartAt = now, Actual = vals.Sum(),
            Tally = new { right = n - left - gold, left, gold },
            Jumps = jumps.Select(j => (object)new { t = j.T, speed = j.Speed, lane = j.Lane, v = j.V }).ToList() };
    }

    void CountToAnswer()
    {
        var c = (CountG)_g!;
        c.Sub = "answer"; c.EndsAt = Now + CountAnswerMs;
        _dSnap = _dSelfAll = _dLive = true;
    }

    void CountReveal()
    {
        var c = (CountG)_g!;
        var ids = c.Guesses.OrderBy(kv => Math.Abs(kv.Value.V - c.Actual)).ThenBy(kv => kv.Value.At).Select(kv => kv.Key).ToList();
        Award(ids, ids, c.Mine);
        c.Top10 = Rows(ids, id => c.Guesses[id].V, id => $"差 {Math.Abs(c.Guesses[id].V - c.Actual)}");
        c.Sub = "reveal"; c.EndsAt = null;
        _dSnap = _dSelfAll = true;
    }

    static List<string> RaceOrder(RaceG r) =>
        r.Order.Concat(r.Counts.Where(kv => !r.Order.Contains(kv.Key)).OrderByDescending(kv => kv.Value).Select(kv => kv.Key)).ToList();
}
