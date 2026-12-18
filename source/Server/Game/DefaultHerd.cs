namespace YearEndRanch.Game;

/// <summary>羊群心理學預設 5 題（與 ClientApp/src/services/defaultHerd.ts 相同）</summary>
public static class DefaultHerd
{
    public static List<HerdQuestion> Create() =>
    [
        Q("h01", "尾牙最想抽到哪一種獎品？", "現金紅包", "特休假", "最新手機", "出國機票"),
        Q("h02", "午餐便當的主菜，你會選？", "排骨", "雞腿", "魚排", "素食"),
        Q("h03", "冬天進補，你站哪一邊？", "羊肉爐", "薑母鴨"),
        Q("h04", "手搖飲的甜度？", "全糖", "半糖", "微糖", "無糖"),
        Q("h05", "開會開到一半，你最常在？", "認真做筆記", "默默點頭", "偷回訊息", "想晚餐吃什麼"),
    ];

    /// <summary>練習用的示範題</summary>
    public static List<HerdQuestion> Demo() => [Q("demo", "試玩題：粽子你吃哪一派？", "北部粽", "南部粽")];

    static HerdQuestion Q(string id, string text, params string[] options) => new() { Id = id, Text = text, Options = options };
}
