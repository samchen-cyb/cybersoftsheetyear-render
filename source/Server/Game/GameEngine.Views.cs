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
                case RaceG r:
                    if (now >= r.EndsAt || (r.Order.Count > 0 && r.Order.Count >= Math.Min(10, Math.Max(1, online)))) EndGame();
                    break;
                case ShearG s:
                    if (now >= s.EndsAt) EndGame();
                    break;
                default:
                    TickFun(now, online);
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

    object? GameState(string view)
    {
        var host = view == "host";
        switch (_g)
        {
            case CountG c:
                return new
                {
                    game = "count", level = c.Level, sub = c.Sub, endsAt = c.EndsAt, answered = c.Guesses.Count,
                    flock = host ? new { startAt = c.StartAt, jumps = c.Jumps } : null,
                    actual = c.Sub == "reveal" ? c.Actual : (int?)null,
                    tally = c.Sub == "reveal" ? c.Tally : null,
                    top10 = c.Sub == "reveal" ? c.Top10 : null,
                };
            case RaceG r:
                return new { game = "race", sub = "running", endsAt = r.EndsAt, goal = r.Goal, lanes = RaceLanes(r),
                    finishers = r.Order.Count, participants = r.Counts.Count(kv => kv.Value > 0) };
            case ShearG s:
                return new { game = "shear", sub = "running", endsAt = s.EndsAt, totalSnips = s.Total, woolPerSheep = s.WoolPerSheep, top10 = ShearTop(s) };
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
            RaceG r => new { game = "race", lanes = RaceLanes(r), finishers = r.Order.Count, participants = r.Counts.Count(kv => kv.Value > 0) },
            ShearG s => new { game = "shear", totalSnips = s.Total, top10 = ShearTop(s) },
            _ => LiveFun(),
        };
    }

    /// <summary>Per-flush caches so building 300 Self payloads stays O(n).</summary>
    sealed class SelfCtx
    {
        public readonly Dictionary<string, int> Ranks;
        public readonly Dictionary<string, int>? RaceIdx;
        public SelfCtx(GameEngine e)
        {
            Ranks = e.Ranks();
            if (e._g is RaceG r) { RaceIdx = new(); var o = RaceOrder(r); for (var i = 0; i < o.Count; i++) RaceIdx[o[i]] = i + 1; }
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
                default:
                    game = SelfFun(id);
                    break;
            }
        }
        return new { player = p.Tag, totalScore = p.TotalScore, rank = ctx.Ranks.GetValueOrDefault(id), totalPlayers = Players.Count,
            game };
    }

    public object AdminState()
    {
        var ranks = Ranks();
        var online = OnlineIds();
        return new
        {
            players = Players.Values.OrderBy(r => ranks[r.Tag.Id]).ThenBy(r => r.JoinedAt)
                .Select(r => new { player = r.Tag, totalScore = r.TotalScore, rank = ranks[r.Tag.Id], online = online.Contains(r.Tag.Id) }).ToList(),
            herd = Herd,
            herdPlayed = _herdPlayed.ToList(),
        };
    }

    // ═══════════════════════ persistence ═══════════════════════
    public SavedState Save() => new()
    {
        Players = Players.Values.ToList(), Herd = Herd, HerdPlayed = _herdPlayed.ToList(), Completed = _completed.ToList(),
        Stages = _stages, Current = _current,
        RoomCode = RoomCode, Options = _options, TagSeq = _tagSeq, PrevRanks = _prevRanks,
        Phase = Phase.Kind is "playing" or "countdown" ? Phase.Rules(Phase.Game!) : Phase,
    };

    public void Load(SavedState s)
    {
        Players.Clear(); _byToken.Clear(); _byEmp.Clear();
        foreach (var r in s.Players) { Players[r.Tag.Id] = r; _byToken[r.Token] = r.Tag.Id; _byEmp[r.Tag.EmpNo] = r.Tag.Id; }
        if (s.Herd is { Count: > 0 }) Herd = s.Herd;
        _herdPlayed = s.HerdPlayed.ToHashSet();
        // older saves had no lineup: the default lineup's ids equal the game ids they stored
        _stages = Stage.AddLevels(s.Stages?.Where(x => Games.IsValid(x.Game)).ToList() ?? []);
        if (_stages.Count == 0) _stages = Stage.Defaults();
        _completed = s.Completed.Intersect(_stages.Select(x => x.Id)).ToHashSet();
        _current = s.Current != null && _stages.Any(x => x.Id == s.Current) ? s.Current : null;
        if (!string.IsNullOrEmpty(s.RoomCode)) RoomCode = s.RoomCode;
        _options = s.Options; _tagSeq = s.TagSeq; _prevRanks = s.PrevRanks; Phase = s.Phase.Game != null && !Games.IsValid(s.Phase.Game) ? Phase.Lobby() : s.Phase; _g = null;
        _dSnap = _dAdmin = _dSelfAll = true;
    }
}
