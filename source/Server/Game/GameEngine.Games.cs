using System.Security.Cryptography;
using System.Text.Json;

namespace YearEndRanch.Game;

public sealed partial class GameEngine
{
    // ── per-game state ──
    sealed class CountG
    {
        public string Sub = "flock"; public long? EndsAt; public int Actual; public List<object> Jumps = new(); public long StartAt;
        public Dictionary<string, (int V, long At)> Guesses = new(); public List<RankRow> Top10 = new();
        public Dictionary<string, (int Rank, int Pts)> Mine = new();
    }
    sealed class QuizG
    {
        /// <summary>the questions this run asks: the bank, or one demo question in a practice run</summary>
        public List<QuizQuestion> Bank = new();
        public string Sub = "question"; public int Index = -1; public long QStart; public long? EndsAt;
        public Dictionary<string, (int C, long Ms)> Answers = new(); public Dictionary<string, int> Totals = new();
        public Dictionary<string, int> LastPts = new(); public int[] Dist = new int[4];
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
    sealed class WolfG
    {
        public string Sub = "green"; public long LightStart, LightEndsAt; public int Round = 1; public int Target;
        public HashSet<string> Participants = new(), Alive = new(), Moved = new();
        public Dictionary<string, double> Pos = new(); public Dictionary<string, long> Since = new();
        public Dictionary<string, string> Reasons = new(); public List<string> CycleCaught = new(), CaughtRecent = new();
        public bool RedChecked; public int MaxRounds = 12; public Dictionary<string, (int Rank, int Pts)> Mine = new();
    }
    sealed class LotteryG { public string Sub = "pen"; public long? RevealAt; public List<string> Winners = new(); }

    static string? GameOf(object? g) => g switch
    {
        CountG => "count", QuizG => "quiz", RaceG => "race", ShearG => "shear", WolfG => "wolf", LotteryG => "lottery",
        IceG => "icecream", CircleG => "circle", DuelG => "duel", HerdG => "herd", FlashG => "flash", _ => null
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
                    if (o.TryGetProperty("wolfFinalists", out var wf) && wf.TryGetInt32(out var n)) _options.WolfFinalists = Math.Clamp(n, 1, 100);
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
                if (Phase.Game == "lottery") return CommandResult.Fail("抽獎沒有試玩");
                return SetPhase(new Phase { Kind = "countdown", Game = Phase.Game, EndsAt = Now + CountdownMs, Trial = true });
            case "startCountdown":
                if (Phase.Kind != "rules") return CommandResult.Fail("請先顯示規則");
                if (Phase.Game == "lottery") { StartGame("lottery"); return CommandResult.Success; }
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
                _completed.Clear(); Finalists.Clear(); _winners.Clear(); _prevRanks.Clear(); _roundPoints.Clear(); _g = null; _current = null;
                _dSelfAll = SaveDirty = true;
                return SetPhase(Phase.Lobby());
            case "quizUpsert":
            {
                if (_g is QuizG) return CommandResult.Fail("快問快答進行中，結束後再編輯");
                if (!cmd.TryGetProperty("question", out var q)) return CommandResult.Fail("缺少題目");
                var text = (Str(q, "text") ?? "").Trim();
                var opts = q.TryGetProperty("options", out var oa) && oa.ValueKind == JsonValueKind.Array
                    ? oa.EnumerateArray().Select(x => (x.GetString() ?? "").Trim()).ToArray() : [];
                if (text.Length == 0 || opts.Length != 4 || opts.Any(o => o.Length == 0)) return CommandResult.Fail("題目和四個選項都要填");
                var ans = q.TryGetProperty("answer", out var a) && a.TryGetInt32(out var ai) ? ai : -1;
                if (ans is < 0 or > 3) return CommandResult.Fail("請選擇正解");
                var id = Str(q, "id");
                if (string.IsNullOrWhiteSpace(id)) id = Rid(8);
                var clean = new QuizQuestion { Id = id, Text = text[..Math.Min(text.Length, 120)], Options = opts.Select(o => o[..Math.Min(o.Length, 40)]).ToArray(), Answer = ans };
                var i = Quiz.FindIndex(x => x.Id == id);
                if (i >= 0) Quiz[i] = clean; else Quiz.Add(clean);
                _dAdmin = SaveDirty = true; return CommandResult.Success;
            }
            case "quizDelete":
                if (_g is QuizG) return CommandResult.Fail("快問快答進行中，結束後再編輯");
                if (Quiz.Count <= 1) return CommandResult.Fail("至少要保留一題");
                Quiz.RemoveAll(q => q.Id == Str(cmd, "id")); _dAdmin = SaveDirty = true; return CommandResult.Success;
            case "quizReorder":
            {
                if (_g is QuizG) return CommandResult.Fail("快問快答進行中，結束後再編輯");
                var ids = cmd.TryGetProperty("ids", out var arr) && arr.ValueKind == JsonValueKind.Array ? arr.EnumerateArray().Select(x => x.GetString() ?? "").ToList() : [];
                var map = Quiz.ToDictionary(q => q.Id);
                var next = ids.Where(map.ContainsKey).Select(id => map[id]).ToList();
                if (next.Count != Quiz.Count) return CommandResult.Fail("題目清單不一致，請重新整理");
                Quiz = next; _dAdmin = SaveDirty = true; return CommandResult.Success;
            }
            case "quizRestoreDefaults":
                if (_g is QuizG) return CommandResult.Fail("快問快答進行中，結束後再編輯");
                Quiz = DefaultQuiz.Create(); _dAdmin = SaveDirty = true; return CommandResult.Success;
            case "lotteryConfig":
            {
                var prize = (Str(cmd, "prize") ?? "").Trim();
                _lottery = new LotteryConfig
                {
                    Prize = prize.Length == 0 ? "幸運獎" : prize[..Math.Min(prize.Length, 30)],
                    Draw = Math.Clamp(cmd.TryGetProperty("draw", out var d) && d.TryGetInt32(out var di) ? di : 1, 1, 20),
                    Pool = Str(cmd, "pool") == "finalists" ? "finalists" : "all",
                    ExcludeWinners = !cmd.TryGetProperty("excludeWinners", out var ex) || ex.ValueKind != JsonValueKind.False,
                };
                _dAdmin = _dSnap = SaveDirty = true; return CommandResult.Success;
            }
            case "lotteryDraw": return LotteryDraw();
            case "playerRemove":
            {
                var id = Str(cmd, "id");
                if (id == null || !Players.Remove(id, out var r)) return CommandResult.Fail("找不到玩家");
                _byToken.Remove(r.Token); _byEmp.Remove(r.Tag.EmpNo); Finalists.Remove(id);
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
                if (Phase.Game == "lottery") { StartGame("lottery"); return CommandResult.Success; }
                return SetPhase(new Phase { Kind = "countdown", Game = Phase.Game, EndsAt = Now + CountdownMs });
            case "countdown": return CommandResult.Fail("倒數中");
            case "playing":
                switch (_g)
                {
                    case CountG c:
                        if (c.Sub == "flock") CountToAnswer(); else if (c.Sub == "answer") CountReveal(); else EndGame();
                        return CommandResult.Success;
                    case QuizG q:
                        if (q.Sub == "question") QuizReveal(); else if (q.Index + 1 < q.Bank.Count) QuizNext(); else EndGame();
                        return CommandResult.Success;
                    case HerdG h:
                        if (h.Sub == "question") HerdReveal(); else if (h.Index + 1 < h.Questions.Count) HerdNext(); else EndGame();
                        return CommandResult.Success;
                    case LotteryG l:
                        return l.Sub == "drawing" ? CommandResult.Fail("抽獎中") : LotteryDraw();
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
                var actual = trial ? 12 + rnd.Next(8) : 38 + rnd.Next(25); // practice: a short flock
                var jumps = new List<(long T, int Speed, int Lane)>();
                // a jump time is when the sheep is over the fence; it enters at the left edge 0.55 × its crossing time
                // earlier, so the first jump waits long enough for even the slowest sheep to walk in from the edge
                double t = FlockLeadMs;
                while (jumps.Count < actual)
                {
                    var burst = 1 + rnd.Next(4);
                    var speed = 1 + rnd.Next(3);
                    for (var i = 0; i < burst && jumps.Count < actual; i++)
                    {
                        jumps.Add(((long)t, speed, rnd.Next(3)));
                        t += 140 + rnd.NextDouble() * 260;
                    }
                    t += 250 + rnd.NextDouble() * 700;
                }
                var end = jumps.Max(j => j.T + CrossMs[j.Speed]);
                _g = new CountG { Sub = "flock", EndsAt = now + end + 600, Actual = actual, StartAt = now,
                    Jumps = jumps.Select(j => (object)new { t = j.T, speed = j.Speed, lane = j.Lane }).ToList() };
                break;
            }
            case "quiz":
                _g = new QuizG { Bank = trial ? DefaultQuiz.Demo() : Quiz.ToList() };
                Phase = new Phase { Kind = "playing", Game = game, Trial = trial ? true : null };
                QuizNext();
                _dAdmin = SaveDirty = true;
                return;
            case "race":
            {
                var shake = _options.RaceMode == "shake";
                _g = new RaceG { Mode = _options.RaceMode, Goal = shake ? 80 : 120, Rate = shake ? 6 : RaceTapRate, StartAt = now, EndsAt = now + 45_000 };
                break;
            }
            case "shear":
                _g = new ShearG { StartAt = now, EndsAt = now + 20_000, Rate = 15, WoolPerSheep = Math.Max(60, online.Count * 16) };
                break;
            case "wolf":
                _g = new WolfG { Sub = "green", LightStart = now, LightEndsAt = now + 4500, Round = 1, Target = _options.WolfFinalists, MaxRounds = trial ? 2 : 12,
                    Participants = new HashSet<string>(online), Alive = new HashSet<string>(online) };
                break;
            case "lottery":
                _g = new LotteryG();
                break;
            default:
                if (!StartFun(game, now, online, trial)) return;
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
            case QuizG q:
                if (q.Sub == "question") QuizReveal();
                top10 = Rows(q.Totals.OrderByDescending(kv => kv.Value).Select(kv => kv.Key), id => q.Totals.GetValueOrDefault(id));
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
            case WolfG w:
            {
                WolfFinish(w);
                var ids = w.Alive.OrderByDescending(id => w.Pos.GetValueOrDefault(id)).ToList();
                top10 = Rows(ids, id => Math.Round(w.Pos.GetValueOrDefault(id), 1), _ => "決賽者");
                break;
            }
            case LotteryG:
                if (_current != null) _completed.Add(_current); _g = null; ShowLeaderboard();
                return;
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
    void CountToAnswer()
    {
        var c = (CountG)_g!;
        c.Sub = "answer"; c.EndsAt = Now + 15_000;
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

    // ── quiz
    void QuizNext()
    {
        var q = (QuizG)_g!;
        q.Index++;
        q.Sub = "question"; q.Answers.Clear(); q.LastPts.Clear(); q.Dist = new int[4];
        q.QStart = Now; q.EndsAt = q.QStart + 10_000;
        _dSnap = _dSelfAll = _dLive = true;
    }

    void QuizReveal()
    {
        var q = (QuizG)_g!;
        var question = q.Bank[q.Index];
        foreach (var (id, a) in q.Answers)
        {
            if (a.C != question.Answer) { q.LastPts[id] = 0; continue; }
            var pts = 50 + (int)Math.Round(50 * Math.Max(0, 1 - a.Ms / 10_000.0));
            q.LastPts[id] = pts;
            q.Totals[id] = q.Totals.GetValueOrDefault(id) + pts;
            AddPoints(id, pts);
        }
        q.Sub = "reveal"; q.EndsAt = null;
        _dSnap = _dSelfAll = true;
    }

    // ── wolf
    void WolfCatch(WolfG w, string id, string reason)
    {
        if (!w.Alive.Remove(id)) return;
        w.Since.Remove(id);
        w.Reasons[id] = reason;
        w.CycleCaught.Add(id);
        w.CaughtRecent.Insert(0, id); if (w.CaughtRecent.Count > 14) w.CaughtRecent.RemoveAt(14);
        if (Players.TryGetValue(id, out var r)) _caughtBuf.Add(r.Tag);
        _dSelf.Add(id); _dLive = true;
    }

    void WolfTick(WolfG w, long now)
    {
        if (w.Sub == "red" && !w.RedChecked && now - w.LightStart >= WolfGraceMs)
        {
            w.RedChecked = true;
            foreach (var id in w.Since.Keys.ToList()) WolfCatch(w, id, "moved-on-red");
        }
        if (now < w.LightEndsAt) return;
        if (w.Sub == "green")
        {
            w.Sub = "yellow"; w.LightStart = now; w.LightEndsAt = now + 1300;
        }
        else if (w.Sub == "yellow")
        {
            foreach (var id in w.Since.Keys.ToList()) Accrue(w, id, now);
            foreach (var id in w.Alive.ToList()) if (!w.Moved.Contains(id)) WolfCatch(w, id, "idle");
            w.Sub = "red"; w.LightStart = now; w.LightEndsAt = now + 2600; w.RedChecked = false;
        }
        else
        {
            if (w.Alive.Count == 0)
            {
                foreach (var id in w.CycleCaught) { w.Alive.Add(id); w.Reasons.Remove(id); _dSelf.Add(id); }
                w.CaughtRecent.Clear();
            }
            if (w.Alive.Count <= w.Target || w.Round >= w.MaxRounds) { EndGame(); return; }
            w.Round++;
            w.Sub = "green"; w.LightStart = now;
            w.LightEndsAt = now + (long)Math.Max(2000, 5000 - w.Round * 250 + Random.Shared.NextDouble() * 1200);
            w.Moved.Clear(); w.CycleCaught.Clear();
            foreach (var id in w.Since.Keys.ToList()) w.Since[id] = now;
        }
        _dSnap = _dSelfAll = _dLive = true;
    }

    void WolfFinish(WolfG w)
    {
        var now = Now;
        foreach (var id in w.Since.Keys.ToList()) Accrue(w, id, now);
        w.Since.Clear();
        var surv = w.Alive.OrderByDescending(id => w.Pos.GetValueOrDefault(id)).ToList();
        foreach (var id in surv.Skip(w.Target)) { w.Alive.Remove(id); w.Reasons[id] = "cut"; }
        var final = surv.Take(w.Target).ToList();
        if (!Trial) Finalists = final.ToHashSet(); // a practice run picks no finalists
        Award(final, w.Participants, w.Mine);
        SaveDirty = true;
    }

    // ── lottery
    List<string> Pool()
    {
        IEnumerable<string> ids = _lottery.Pool == "finalists" ? Finalists.Where(Players.ContainsKey) : Players.Keys;
        if (_lottery.ExcludeWinners)
        {
            var won = _winners.Select(w => w.Player.Id).ToHashSet();
            ids = ids.Where(id => !won.Contains(id));
        }
        return ids.ToList();
    }

    CommandResult LotteryDraw()
    {
        if (_g is not LotteryG l || Phase.Kind != "playing") return CommandResult.Fail("請先開始羊圈抽獎");
        if (l.Sub == "drawing") return CommandResult.Fail("抽獎中");
        var pool = Pool();
        if (pool.Count == 0) return CommandResult.Fail(_lottery.Pool == "finalists" ? "沒有可抽的決賽者（先玩狼來了，或改成全體玩家）" : "抽獎池是空的");
        var winners = new List<string>();
        for (var i = 0; i < _lottery.Draw && pool.Count > 0; i++)
        {
            var k = RandomNumberGenerator.GetInt32(pool.Count);
            winners.Add(pool[k]);
            pool.RemoveAt(k);
        }
        l.Winners = winners; l.Sub = "drawing"; l.RevealAt = Now + 6500;
        _dSnap = _dSelfAll = true;
        return CommandResult.Success;
    }

    static List<string> RaceOrder(RaceG r) =>
        r.Order.Concat(r.Counts.Where(kv => !r.Order.Contains(kv.Key)).OrderByDescending(kv => kv.Value).Select(kv => kv.Key)).ToList();
}
