import type { QuizQuestion } from './IGameClient';

// 10 羊年冷知識（與 Server/Game/DefaultQuiz.cs 相同）
export const DEFAULT_QUIZ: QuizQuestion[] = [
  { id: 'q01', text: '2027 年是農曆什麼年？', options: ['乙未年', '丁未年', '己未年', '辛未年'], answer: 1 },
  { id: 'q02', text: '羊在十二生肖中排第幾？', options: ['第 6', '第 7', '第 8', '第 9'], answer: 2 },
  { id: 'q03', text: '「三陽開泰」的「三陽」原本指的是？', options: ['三隻羊', '三個太陽', '易經泰卦下方的三個陽爻', '三位財神'], answer: 2 },
  { id: 'q04', text: '綿羊的瞳孔是什麼形狀？', options: ['圓形', '橫向長方形', '直立細縫', '愛心形'], answer: 1 },
  { id: 'q05', text: '1996 年誕生、第一隻由成年體細胞複製的哺乳動物叫什麼？', options: ['桃莉', '瑪莉', '莎莉', '茉莉'], answer: 0 },
  { id: 'q06', text: '羊是反芻動物，胃分成幾個胃室？', options: ['1 個', '2 個', '3 個', '4 個'], answer: 3 },
  { id: 'q07', text: '成語「亡羊補牢」的意思是？', options: ['羊跑了就算了', '出了差錯後及時補救', '先把圍欄蓋好', '貪小便宜吃大虧'], answer: 1 },
  { id: 'q08', text: '高級毛料「喀什米爾」主要來自哪種動物？', options: ['山羊', '綿羊', '羊駝', '兔子'], answer: 0 },
  { id: 'q09', text: '地支「未」對應的時辰是幾點？', options: ['09–11 時', '11–13 時', '13–15 時', '15–17 時'], answer: 2 },
  { id: 'q10', text: '俗語「羊毛出在羊身上」比喻什麼？', options: ['羊毛品質很好', '東西要看產地', '要愛護動物', '得到的好處，代價其實還是自己付'], answer: 3 },
];
