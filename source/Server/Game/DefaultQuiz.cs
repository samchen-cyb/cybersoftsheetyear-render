namespace YearEndRanch.Game;

/// <summary>10 羊年冷知識（與 ClientApp/src/services/defaultQuiz.ts 相同）</summary>
public static class DefaultQuiz
{
    public static List<QuizQuestion> Create() =>
    [
        Q("q01", "2027 年是農曆什麼年？", 1, "乙未年", "丁未年", "己未年", "辛未年"),
        Q("q02", "羊在十二生肖中排第幾？", 2, "第 6", "第 7", "第 8", "第 9"),
        Q("q03", "「三陽開泰」的「三陽」原本指的是？", 2, "三隻羊", "三個太陽", "易經泰卦下方的三個陽爻", "三位財神"),
        Q("q04", "綿羊的瞳孔是什麼形狀？", 1, "圓形", "橫向長方形", "直立細縫", "愛心形"),
        Q("q05", "1996 年誕生、第一隻由成年體細胞複製的哺乳動物叫什麼？", 0, "桃莉", "瑪莉", "莎莉", "茉莉"),
        Q("q06", "羊是反芻動物，胃分成幾個胃室？", 3, "1 個", "2 個", "3 個", "4 個"),
        Q("q07", "成語「亡羊補牢」的意思是？", 1, "羊跑了就算了", "出了差錯後及時補救", "先把圍欄蓋好", "貪小便宜吃大虧"),
        Q("q08", "高級毛料「喀什米爾」主要來自哪種動物？", 0, "山羊", "綿羊", "羊駝", "兔子"),
        Q("q09", "地支「未」對應的時辰是幾點？", 2, "09–11 時", "11–13 時", "13–15 時", "15–17 時"),
        Q("q10", "俗語「羊毛出在羊身上」比喻什麼？", 3, "羊毛品質很好", "東西要看產地", "要愛護動物", "得到的好處，代價其實還是自己付"),
    ];

    /// <summary>練習用的示範題，不會先洩漏正式題目</summary>
    public static List<QuizQuestion> Demo() => [Q("demo", "試玩題：綿羊會游泳嗎？", 0, "會", "不會", "只會狗爬式", "只在夢裡")];

    static QuizQuestion Q(string id, string text, int answer, params string[] options) =>
        new() { Id = id, Text = text, Answer = answer, Options = options };
}
