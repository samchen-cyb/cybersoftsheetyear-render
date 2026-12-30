namespace YearEndRanch.Game;

// JSON shapes mirror ClientApp/src/services/IGameClient.ts (camelCase, nulls omitted).

public static class Games
{
    /// <summary>Every game the engine knows, in the order of the default lineup.</summary>
    public static readonly string[] Order = ["count", "herd", "race", "circle", "shear"];
    public static bool IsValid(string? g) => g != null && Array.IndexOf(Order, g) >= 0;
}

/// <summary>One entry in the evening's lineup. The same game may appear more than once.</summary>
public sealed class Stage
{
    public string Id { get; set; } = "";
    public string Game { get; set; } = "";
    public string? Title { get; set; }
    /// <summary>數羊 only: 1 = sheep running left and right, 2 = golden sheep too</summary>
    public int? Level { get; set; }

    /// <summary>Each game once, 數羊 as two levels.</summary>
    public static List<Stage> Defaults() => Games.Order.SelectMany(g => g == "count"
        ? new[] { new Stage { Id = "count", Game = g, Level = 1 }, new Stage { Id = "count2", Game = g, Level = 2 } }
        : [new Stage { Id = g, Game = g }]).ToList();

    /// <summary>
    /// Saves from before 數羊 had levels: a single 數羊 stage becomes level 1 followed by a new level 2;
    /// with several, the first is level 1 and the others level 2.
    /// </summary>
    public static List<Stage> AddLevels(List<Stage> stages)
    {
        var old = stages.Where(x => x.Game == "count" && x.Level == null).ToList();
        if (old.Count == 0) return stages;
        var title = old[0].Title == "夢境試煉：羊群召喚術" ? null : old[0].Title; // now the default name, with its level
        for (var i = 0; i < old.Count; i++) old[i].Level = i == 0 ? 1 : 2;
        if (old.Count > 1 || stages.Any(x => x.Id == "count2")) return stages;
        string? Suffix(string s) => title == null ? null : title[..Math.Min(title.Length, 17)] + s;
        old[0].Title = Suffix("（一）");
        stages.Insert(stages.IndexOf(old[0]) + 1, new Stage { Id = "count2", Game = "count", Level = 2, Title = Suffix("（二）") });
        return stages;
    }
}

public sealed record PlayerTag(string Id, string Nickname, string EmpNo, int TagNo, int TagColor);

/// <summary>Art: the player's circle stroke, shown on the results screen.</summary>
public sealed record RankRow(int Rank, PlayerTag Player, double Value, string? Detail = null, int[]? Art = null);

/// <summary>羊群心理學題目：2～4 個選項，沒有標準答案，多數決。</summary>
public sealed class HerdQuestion
{
    public string Id { get; set; } = "";
    public string Text { get; set; } = "";
    public string[] Options { get; set; } = ["", ""];
}

public sealed class GameOptions
{
    /// <summary>羊群心理學一局出幾題</summary>
    public int HerdPerRound { get; set; } = 8;
}

/// <summary>Global phase. Fields that don't apply stay null and are omitted from JSON.</summary>
public sealed class Phase
{
    public string Kind { get; set; } = "lobby"; // lobby | rules | countdown | playing | roundResult | leaderboard
    public string? Game { get; set; }
    public long? EndsAt { get; set; }
    public List<RankRow>? Top10 { get; set; }
    public Dictionary<string, int>? Movers { get; set; }
    /// <summary>a practice run: countdown, playing and its results carry it; nothing it does counts</summary>
    public bool? Trial { get; set; }

    public static Phase Lobby() => new() { Kind = "lobby" };
    public static Phase Rules(string g) => new() { Kind = "rules", Game = g };
}

public sealed record CommandResult(bool Ok, string? Error = null)
{
    public static readonly CommandResult Success = new(true);
    public static CommandResult Fail(string e) => new(false, e);
}

public sealed class PlayerRecord
{
    public PlayerTag Tag { get; set; } = null!;
    public string Token { get; set; } = "";
    public int TotalScore { get; set; }
    public long JoinedAt { get; set; }
}

public sealed class SavedState
{
    public List<PlayerRecord> Players { get; set; } = [];
    public List<HerdQuestion>? Herd { get; set; }
    public List<string> HerdPlayed { get; set; } = [];  // question ids already asked
    public List<string> Completed { get; set; } = [];   // stage ids
    public List<Stage>? Stages { get; set; }
    public string? Current { get; set; }
    public string RoomCode { get; set; } = "";
    public GameOptions Options { get; set; } = new();
    public int TagSeq { get; set; }
    public Phase Phase { get; set; } = Phase.Lobby();
    public Dictionary<string, int> PrevRanks { get; set; } = [];
}

/// <summary>A message the loop will push: target is host | admin | players | p:{playerId}.</summary>
public sealed record OutMsg(string Group, string Method, object Payload);
