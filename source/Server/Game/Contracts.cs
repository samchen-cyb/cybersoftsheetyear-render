namespace YearEndRanch.Game;

// JSON shapes mirror ClientApp/src/services/IGameClient.ts (camelCase, nulls omitted).

public static class Games
{
    /// <summary>Every game the engine knows, in the order of the default lineup.</summary>
    public static readonly string[] Order = ["count", "quiz", "herd", "icecream", "flash", "race", "circle", "shear", "duel", "wolf", "lottery"];
    public static bool IsValid(string? g) => g != null && Array.IndexOf(Order, g) >= 0;
}

/// <summary>One entry in the evening's lineup. The same game may appear more than once.</summary>
public sealed class Stage
{
    public string Id { get; set; } = "";
    public string Game { get; set; } = "";
    public string? Title { get; set; }

    public static List<Stage> Defaults() => Games.Order.Select(g => new Stage { Id = g, Game = g }).ToList();
}

public sealed record PlayerTag(string Id, string Nickname, string EmpNo, int TagNo, int TagColor);

/// <summary>Art: the player's work for games that show it on the results screen (circle stroke, ice-cream tower).</summary>
public sealed record RankRow(int Rank, PlayerTag Player, double Value, string? Detail = null, int[]? Art = null);

public sealed class QuizQuestion
{
    public string Id { get; set; } = "";
    public string Text { get; set; } = "";
    public string[] Options { get; set; } = ["", "", "", ""];
    public int Answer { get; set; }
}

/// <summary>羊群心理學題目：2～4 個選項，沒有標準答案，多數決。</summary>
public sealed class HerdQuestion
{
    public string Id { get; set; } = "";
    public string Text { get; set; } = "";
    public string[] Options { get; set; } = ["", ""];
}

public sealed record LotteryWin(PlayerTag Player, string Prize, long At);

public sealed class LotteryConfig
{
    public string Prize { get; set; } = "頭獎";
    public int Draw { get; set; } = 1;
    public string Pool { get; set; } = "all"; // all | finalists
    public bool ExcludeWinners { get; set; } = true;
}

public sealed class GameOptions
{
    public string RaceMode { get; set; } = "tap"; // tap | shake
    public int WolfFinalists { get; set; } = 10;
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
    public List<QuizQuestion> Quiz { get; set; } = [];
    public List<HerdQuestion>? Herd { get; set; }
    public List<LotteryWin> Winners { get; set; } = [];
    public List<string> Finalists { get; set; } = [];
    public List<string> Completed { get; set; } = [];   // stage ids
    public List<Stage>? Stages { get; set; }
    public string? Current { get; set; }
    public string RoomCode { get; set; } = "";
    public GameOptions Options { get; set; } = new();
    public LotteryConfig Lottery { get; set; } = new();
    public int TagSeq { get; set; }
    public Phase Phase { get; set; } = Phase.Lobby();
    public Dictionary<string, int> PrevRanks { get; set; } = [];
}

/// <summary>A message the loop will push: target is host | admin | players | p:{playerId}.</summary>
public sealed record OutMsg(string Group, string Method, object Payload);
