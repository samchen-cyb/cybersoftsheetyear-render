namespace YearEndRanch.Game;

public sealed partial class GameEngine
{
    // ═══════════════════════ tick & collect ═══════════════════════
    /// <summary>Advances timers and returns the messages to push. Call under <see cref="Gate"/>.</summary>
    public List<OutMsg> Tick()
    {
        var now = Now;
        if (Phase.Kind == "countdown" && now >= Phase.EndsAt) StartGame(Phase.Game!);
        if (Phase.Kind == "playing" && _g is TapG tg) SettleTaps(tg, now);
        if (Phase.Kind == "playing" && _g != null)
        {
            var online = OnlineIds().Count;
            switch (_g)
            {
                case CountG c:
                    if (c.Sub == "flock" && now >= c.EndsAt) CountToAnswer();
                    else if (c.Sub == "answer" && (now >= c.EndsAt || (c.Guesses.Count > 0 && c.Guesses.Count >= online))) CountReveal();
                    break;
                case QuizG q:
                    if (q.Sub == "question" && (now >= q.EndsAt || (q.Answers.Count > 0 && q.Answers.Count >= online))) QuizReveal();
                    break;
                case RaceG r:
                    if (now >= r.EndsAt || (r.Order.Count > 0 && r.Order.Count >= Math.Min(10, Math.Max(1, online)))) EndGame();
                    break;
                case ShearG s:
                    if (now >= s.EndsAt) EndGame();
                    break;
                case WolfG w:
                    WolfTick(w, now);
                    break;
                default:
                    TickFun(now, online);
                    break;
                case LotteryG l:
                    if (l.Sub == "drawing" && now >= l.RevealAt)
                    {
                        foreach (var id in l.Winners) if (Players.TryGetValue(id, out var p)) _winners.Add(new LotteryWin(p.Tag, _lottery.Prize, now));
                        l.Sub = "winner";
                        _dSnap = _dSelfAll = _dAdmin = SaveDirty = true;
                    }
                    break;
            }
        }
        return Flush(now);
    }

    List<OutMsg> Flush(long now)
    {
        var outbox = new List<OutMsg>();
        if (_kicks.Count > 0) { outbox.AddRange(_kicks); _kicks.Clear(); }
        if (_dSnap)
        {
            _dSnap = false;
            _seq++;
            var hostSnap = Snapshot("host");
            outbox.Add(new OutMsg("host", "Snapshot", hostSnap));
            outbox.Add(new OutMsg("admin", "Snapshot", hostSnap));
            outbox.Add(new OutMsg("players", "Snapshot", Snapshot("player")));
        }
        if (_dLive && now - _lastLive >= 100)
        {
            _dLive = false; _lastLive = now;
            var live = Live();
            if (live != null) { outbox.Add(new OutMsg("host", "Live", live)); outbox.Add(new OutMsg("admin", "Live", live)); }
        }
        if (_joined.Count > 0 && now - _lastJoin >= 250)
        {
            outbox.Add(new OutMsg("host", "PlayersJoined", _joined.ToList()));
            _joined.Clear(); _lastJoin = now;
        }
        if (_caughtBuf.Count > 0) { outbox.Add(new OutMsg("host", "WolfCaught", _caughtBuf.ToList())); _caughtBuf.Clear(); }

        var selfIds = new HashSet<string>(_dSelf);
        var online = OnlineIds();
        if (_dSelfAll) selfIds.UnionWith(online);
        if (_dSelfLive && now - _lastSelfLive >= 500) { _dSelfLive = false; _lastSelfLive = now; selfIds.UnionWith(online); }
        if (selfIds.Count > 0)
        {
            var ctx = new SelfCtx(this);
            foreach (var id in selfIds)
                if (online.Contains(id) && Players.ContainsKey(id)) outbox.Add(new OutMsg("p:" + id, "Self", Self(id, ctx)));
        }
        _dSelf.Clear(); _dSelfAll = false;

        if (_dAdmin && now - _lastAdmin >= 1000)
        {
            _dAdmin = false; _lastAdmin = now;
            outbox.Add(new OutMsg("admin", "AdminState", AdminState()));
        }
        return outbox;
    }

    // ═══════════════════════ views ═══════════════════════
    public Dictionary<string, int> Ranks()
    {
        var m = new Dictionary<string, int>();
        int rank = 0, i = 0, prev = int.MinValue;
        foreach (var r in Players.Values.OrderByDescending(r => r.TotalScore).ThenBy(r => r.JoinedAt))
        {
            i++;
            if (r.TotalScore != prev) { rank = i; prev = r.TotalScore; }
            m[r.Tag.Id] = rank;
        }
        return m;
    }

    public object Snapshot(string view) => new
    {
        seq = _seq,
        serverTime = Now,
        roomCode = RoomCode,
        // phones never draw the results' artwork, so their copy goes without it
        phase = view == "player" && Phase.Top10?.Any(r => r.Art != null) == true
            ? new Phase { Kind = Phase.Kind, Game = Phase.Game, EndsAt = Phase.EndsAt, Top10 = Phase.Top10.Select(r => r with { Art = null }).ToList(), Movers = Phase.Movers, Trial = Phase.Trial }
            : Phase,
        game = GameState(view),
        counts = new { registered = Players.Count, online = OnlineIds().Count },
        stages = _stages,
        current = _current,
        completed = _completed.ToList(),
        options = _options,
        lobby = view == "host" && Phase.Kind == "lobby"
            ? Players.Values.OrderByDescending(r => r.JoinedAt).Take(50).Select(r => r.Tag).ToList() : null,
    };

    List<PlayerTag> TagsOf(IEnumerable<string> ids) =>
        ids.Select(id => Players.TryGetValue(id, out var r) ? r.Tag : null).Where(t => t != null).ToList()!;

    object RaceLanes(RaceG r) => TagsOf(RaceOrder(r).Take(10))
        .Select(t => new { player = t, progress = Math.Min(1.0, r.Counts.GetValueOrDefault(t.Id) / (double)r.Goal), finished = r.Order.Contains(t.Id) }).ToList();

    List<RankRow> ShearTop(ShearG s) => Rows(s.Counts.OrderByDescending(kv => kv.Value).Select(kv => kv.Key), id => s.Counts.GetValueOrDefault(id));

    object WolfFront(WolfG w) => w.Alive.OrderByDescending(id => w.Pos.GetValueOrDefault(id)).Take(40)
        .Where(Players.ContainsKey).Select(id => new { player = Players[id].Tag, position = Math.Round(w.Pos.GetValueOrDefault(id), 2) }).ToList();

    object? GameState(string view)
    {
        var host = view == "host";
        switch (_g)
        {
            case CountG c:
                return new
                {
                    game = "count", sub = c.Sub, endsAt = c.EndsAt, answered = c.Guesses.Count,
                    flock = host ? new { startAt = c.StartAt, jumps = c.Jumps } : null,
                    actual = c.Sub == "reveal" ? c.Actual : (int?)null,
                    top10 = c.Sub == "reveal" ? c.Top10 : null,
                };
            case QuizG q:
            {
                var question = q.Index >= 0 && q.Index < q.Bank.Count ? q.Bank[q.Index] : null;
                return new
                {
                    game = "quiz", sub = q.Sub, index = q.Index, total = q.Bank.Count, endsAt = q.EndsAt, timeLimit = 10_000,
                    question = question == null ? null : new { text = question.Text, options = question.Options },
                    answered = q.Answers.Count,
                    reveal = q.Sub == "reveal" && question != null
                        ? new { correct = question.Answer, distribution = q.Dist.ToArray(), top10 = Rows(q.Totals.OrderByDescending(kv => kv.Value).Select(kv => kv.Key), id => q.Totals[id]) }
                        : null,
                };
            }
            case RaceG r:
                return new { game = "race", sub = "running", endsAt = r.EndsAt, goal = r.Goal, mode = r.Mode, lanes = RaceLanes(r),
                    finishers = r.Order.Count, participants = r.Counts.Count(kv => kv.Value > 0) };
            case ShearG s:
                return new { game = "shear", sub = "running", endsAt = s.EndsAt, totalSnips = s.Total, woolPerSheep = s.WoolPerSheep, top10 = ShearTop(s) };
            case WolfG w:
                return new { game = "wolf", sub = w.Sub, lightEndsAt = w.LightEndsAt, round = w.Round, alive = w.Alive.Count,
                    participants = w.Participants.Count, finalistsTarget = w.Target, caught = TagsOf(w.CaughtRecent),
                    front = host ? WolfFront(w) : new List<object>() };
            case LotteryG l:
            {
                var pool = Pool();
                return new
                {
                    game = "lottery", sub = l.Sub, prize = _lottery.Prize, draw = _lottery.Draw, pool = _lottery.Pool,
                    excludeWinners = _lottery.ExcludeWinners, poolSize = pool.Count,
                    penPlayers = host ? TagsOf(l.Sub == "pen" ? pool : pool.Union(l.Winners)) : null,
                    winners = host || l.Sub == "winner" ? TagsOf(l.Winners) : null,
                    revealAt = l.RevealAt,
                };
            }
        }
        return GameStateFun(view);
    }

    object? Live()
    {
        if (Phase.Kind != "playing") return null;
        var online = OnlineIds().Count;
        return _g switch
        {
            CountG c => new { game = "count", answered = c.Guesses.Count, online },
            QuizG q => new { game = "quiz", answered = q.Answers.Count, online },
            RaceG r => new { game = "race", lanes = RaceLanes(r), finishers = r.Order.Count, participants = r.Counts.Count(kv => kv.Value > 0) },
            ShearG s => new { game = "shear", totalSnips = s.Total, top10 = ShearTop(s) },
            WolfG w => new { game = "wolf", alive = w.Alive.Count, front = WolfFront(w) },
            _ => LiveFun(),
        };
    }

    /// <summary>Per-flush caches so building 300 Self payloads stays O(n).</summary>
    sealed class SelfCtx
    {
        public readonly Dictionary<string, int> Ranks;
        public readonly Dictionary<string, int>? RaceIdx;
        public readonly HashSet<string>? Pool;
        public SelfCtx(GameEngine e)
        {
            Ranks = e.Ranks();
            if (e._g is RaceG r) { RaceIdx = new(); var o = RaceOrder(r); for (var i = 0; i < o.Count; i++) RaceIdx[o[i]] = i + 1; }
            if (e._g is LotteryG) Pool = e.Pool().ToHashSet();
        }
    }

    public object Self(string id) => Self(id, new SelfCtx(this));

    object Self(string id, SelfCtx ctx)
    {
        var p = Players[id];
        object? game = null;
        if (Phase.Kind is "playing" or "roundResult")
        {
            switch (_g)
            {
                case CountG c:
                {
                    var has = c.Mine.TryGetValue(id, out var m);
                    game = new { game = "count", submitted = c.Guesses.TryGetValue(id, out var gv) ? gv.V : (int?)null,
                        roundRank = has && m.Rank > 0 ? m.Rank : (int?)null, points = has ? m.Pts : (int?)null };
                    break;
                }
                case QuizG q:
                {
                    var hasA = q.Answers.TryGetValue(id, out var a);
                    var question = q.Index >= 0 && q.Index < q.Bank.Count ? q.Bank[q.Index] : null;
                    game = new { game = "quiz", index = q.Index, choice = hasA ? a.C : (int?)null,
                        correct = q.Sub == "reveal" && hasA ? a.C == question?.Answer : (bool?)null,
                        points = q.Sub == "reveal" ? q.LastPts.GetValueOrDefault(id) : (int?)null,
                        quizTotal = q.Totals.GetValueOrDefault(id) };
                    break;
                }
                case RaceG r:
                {
                    var has = r.Mine.TryGetValue(id, out var m);
                    int? rank = has && m.Rank > 0 ? m.Rank : ctx.RaceIdx != null && ctx.RaceIdx.TryGetValue(id, out var ri) ? ri : null;
                    game = new { game = "race", progress = r.Counts.GetValueOrDefault(id), rank, points = has ? m.Pts : (int?)null };
                    break;
                }
                case ShearG s:
                {
                    var has = s.Mine.TryGetValue(id, out var m);
                    game = new { game = "shear", snips = s.Counts.GetValueOrDefault(id), rank = has && m.Rank > 0 ? m.Rank : (int?)null, points = has ? m.Pts : (int?)null };
                    break;
                }
                case WolfG w:
                {
                    var has = w.Mine.TryGetValue(id, out var m);
                    game = new { game = "wolf", participant = w.Participants.Contains(id), alive = w.Alive.Contains(id),
                        position = Math.Round(w.Pos.GetValueOrDefault(id), 1), caughtReason = w.Reasons.GetValueOrDefault(id),
                        points = has ? m.Pts : (int?)null };
                    break;
                }
                default:
                    game = SelfFun(id, p);
                    break;
                case LotteryG l:
                {
                    var won = l.Sub == "winner" && l.Winners.Contains(id);
                    game = new { game = "lottery", inPool = (ctx.Pool?.Contains(id) ?? false) || l.Winners.Contains(id),
                        won = won ? new { prize = _lottery.Prize } : null };
                    break;
                }
            }
        }
        return new { player = p.Tag, totalScore = p.TotalScore, rank = ctx.Ranks.GetValueOrDefault(id), totalPlayers = Players.Count,
            finalist = Finalists.Contains(id), game };
    }

    public object AdminState()
    {
        var ranks = Ranks();
        var online = OnlineIds();
        return new
        {
            players = Players.Values.OrderBy(r => ranks[r.Tag.Id]).ThenBy(r => r.JoinedAt)
                .Select(r => new { player = r.Tag, totalScore = r.TotalScore, rank = ranks[r.Tag.Id], online = online.Contains(r.Tag.Id), finalist = Finalists.Contains(r.Tag.Id) }).ToList(),
            quiz = Quiz,
            herd = Herd,
            winners = Enumerable.Reverse(_winners).ToList(),
            lottery = _lottery,
        };
    }

    // ═══════════════════════ persistence ═══════════════════════
    public SavedState Save() => new()
    {
        Players = Players.Values.ToList(), Quiz = Quiz, Herd = Herd, Winners = _winners, Finalists = Finalists.ToList(), Completed = _completed.ToList(),
        Stages = _stages, Current = _current,
        RoomCode = RoomCode, Options = _options, Lottery = _lottery, TagSeq = _tagSeq, PrevRanks = _prevRanks,
        Phase = Phase.Kind is "playing" or "countdown" ? Phase.Rules(Phase.Game!) : Phase,
    };

    public void Load(SavedState s)
    {
        Players.Clear(); _byToken.Clear(); _byEmp.Clear();
        foreach (var r in s.Players) { Players[r.Tag.Id] = r; _byToken[r.Token] = r.Tag.Id; _byEmp[r.Tag.EmpNo] = r.Tag.Id; }
        if (s.Quiz.Count > 0) Quiz = s.Quiz;
        if (s.Herd is { Count: > 0 }) Herd = s.Herd;
        _winners = s.Winners; Finalists = s.Finalists.ToHashSet(); _completed = s.Completed.ToHashSet();
        // older saves had no lineup: the default lineup's ids equal the game ids they stored
        _stages = s.Stages is { Count: > 0 } ? s.Stages : Stage.Defaults();
        _current = s.Current != null && _stages.Any(x => x.Id == s.Current) ? s.Current : null;
        if (!string.IsNullOrEmpty(s.RoomCode)) RoomCode = s.RoomCode;
        _options = s.Options; _lottery = s.Lottery; _tagSeq = s.TagSeq; _prevRanks = s.PrevRanks; Phase = s.Phase; _g = null;
        _dSnap = _dAdmin = _dSelfAll = true;
    }
}
